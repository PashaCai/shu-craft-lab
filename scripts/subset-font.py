"""Offline font builder for build-fonts.mjs. Uses the HarfBuzz subset C API."""
import ctypes as ct
import pathlib
import sys

library, source, characters, destination = sys.argv[1:]
hb = ct.CDLL(library)
pointer = ct.c_void_p
uint = ct.c_uint


def bind(name, result, *args):
    function = getattr(hb, name)
    function.restype = result
    function.argtypes = list(args)
    return function


blob_from_file = bind("hb_blob_create_from_file_or_fail", pointer, ct.c_char_p)
face_from_blob = bind("hb_face_create", pointer, pointer, uint)
new_input = bind("hb_subset_input_create_or_fail", pointer)
unicode_set = bind("hb_subset_input_unicode_set", pointer, pointer)
subset_set = bind("hb_subset_input_set", pointer, pointer, uint)
add = bind("hb_set_add", None, pointer, uint)
pin = bind("hb_subset_input_pin_axis_location", ct.c_int, pointer, pointer, uint, ct.c_float)
subset = bind("hb_subset_or_fail", pointer, pointer, pointer)
face_blob = bind("hb_face_reference_blob", pointer, pointer)
blob_bytes = bind("hb_blob_get_data", pointer, pointer, ct.POINTER(uint))
release_input = bind("hb_subset_input_destroy", None, pointer)
release_blob = bind("hb_blob_destroy", None, pointer)
release_face = bind("hb_face_destroy", None, pointer)

original = blob_from_file(source.encode("utf-8"))
if not original:
    raise ValueError(f"Cannot open {source}")
face = face_from_blob(original, 0)
codepoints = set(map(ord, pathlib.Path(characters).read_text(encoding="utf-8")))
for weight in [600, 900]:
    options = new_input()
    charset = unicode_set(options)
    for cp in codepoints:
        add(charset, cp)
    # Retain substitutions used by vertical Chinese punctuation.
    features = subset_set(options, 6)  # HB_SUBSET_SETS_LAYOUT_FEATURE_TAG
    for feature in (b"vert", b"vrt2"):
        add(features, int.from_bytes(feature, "big"))
    if not pin(options, face, int.from_bytes(b"wght", "big"), weight):
        raise ValueError(f"Cannot instantiate wght={weight}")
    result = subset(face, options)
    if not result:
        raise ValueError(f"Cannot subset wght={weight}")
    blob = face_blob(result)
    size = uint()
    data = blob_bytes(blob, ct.byref(size))
    pathlib.Path(destination, f"{weight}.ttf").write_bytes(ct.string_at(data, size.value))
    release_blob(blob)
    release_face(result)
    release_input(options)
release_face(face)
release_blob(original)
