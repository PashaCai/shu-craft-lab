import * as CANNON from 'cannon-es';

const { Vec3, Box, Sphere, Cylinder } = CANNON;
export const pileCenter = new Vec3(0, 4.4, 0);

export function createPileWorld() {
  const world = new CANNON.World({ gravity: new Vec3() });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = 8;
  world.defaultContactMaterial.friction = .35;
  world.defaultContactMaterial.restitution = .26;
  const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  return world;
}

export function pieceBody(id, dimensions) {
  const { x, y, z } = dimensions;
  const body = new CANNON.Body({ mass: 1, linearDamping: .45, angularDamping: .45 });
  switch (id) {
    case 'bead':
      body.addShape(new Sphere(x / 2));
      break;
    case 'gourd':
      body.addShape(new Sphere(x / 2), new Vec3(0, -y * .19, 0));
      body.addShape(new Sphere(x * .31), new Vec3(0, y * .23, 0));
      break;
    case 'cup':
    case 'vase':
      body.addShape(new Cylinder(x * .46, x * .37, y, 12));
      break;
    case 'yuanbao':
      body.addShape(new Box(new Vec3(x * .47, y * .24, z * .39)));
      body.addShape(new Sphere(z * .46), new Vec3(0, -.04 * y, 0));
      break;
    case 'hairpin':
      body.addShape(new Sphere(x / 2), new Vec3(0, y * .39, 0));
      body.addShape(new Box(new Vec3(x * .12, y * .43, x * .12)), new Vec3(0, -y * .07, 0));
      break;
    case 'tile':
      body.addShape(new Box(new Vec3(x / 2, y / 2, z / 2)));
      break;
  }
  return body;
}

export function grabBody(world, body, point) {
  const anchor = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, collisionFilterMask: 0 });
  anchor.position.copy(point);
  const local = body.pointToLocalFrame(anchor.position);
  const joint = new CANNON.PointToPointConstraint(body, local, anchor, new Vec3(), 400);
  world.addBody(anchor);
  world.addConstraint(joint);
  return {
    move(point) { anchor.position.copy(point); },
    release() { world.removeConstraint(joint); world.removeBody(anchor); }
  };
}

// A soft clearance around the colliders leaves daylight between suspended pieces.
// With gravity on, only solid contacts remain and vessels can stack on the paper.
export function floatPieces(pieces, held, time, reducedMotion) {
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i];
    if (a.removing || a === held || a.freeUntil > time) continue;
    const body = a.body, point = body.position;
    const k = 1.65;
    body.force.x += (pileCenter.x - point.x) * k - .7 * body.velocity.x;
    body.force.y += (pileCenter.y - point.y) * k - 1.35 * body.velocity.y;
    body.force.z += (pileCenter.z - point.z) * k * 2.7 - .8 * body.velocity.z;
    if (!reducedMotion) {
      body.force.y += .32 * Math.sin(time * .7 + a.phase);
      body.torque.y += .025 * Math.sin(time * .23 + a.phase);
    }
    for (let j = 0; j < pieces.length; j++) {
      const b = pieces[j];
      if (b === a || b.removing) continue;
      const other = b.body.position;
      const dx = point.x - other.x, dy = point.y - other.y, dz = point.z - other.z;
      const clearance = a.radius + b.radius + .34;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= clearance * clearance || d2 < .0001) continue;
      const d = Math.sqrt(d2), push = (clearance - d) * 15 / d;
      body.force.x += dx * push;
      body.force.y += dy * push;
      body.force.z += dz * push;
    }
  }
}
