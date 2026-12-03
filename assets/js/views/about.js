import { RESTORE } from '../data/content.js';
import { getPage } from '../core/routes.js';
import { mountRestoreGallery, photoButton } from '../ui/restore-photo.js';

export function mountAbout(view, signal) {
  const w = RESTORE.workshop;
  const visit = getPage('visit');
  const page = document.createElement('article');
  page.className = 'restore-page route-enter';
  page.innerHTML = `<section class="restore-workshop restore-wrap" aria-labelledby="restore-workshop-title">
    <h1 id="restore-workshop-title" class="restore-heading">${w.title}</h1>
    <div class="restore-workshop-intro"><figure data-gallery="workshop">${photoButton(w.photo, w.caption)}
      <figcaption>${w.caption}</figcaption></figure><div><p>${w.heritage}</p><p>${w.text}</p></div></div>
    <div class="restore-courses"><h2 id="restore-courses-title">${w.coursesTitle}</h2>
      <table aria-labelledby="restore-courses-title"><tbody>${w.courses.map(course =>
        `<tr><th scope="row">${course.name}</th><td>${course.time}</td><td>${course.text}</td></tr>`).join('')}</tbody></table>
      <p>${w.courseNote}</p></div>
    <h2>${w.worksTitle}</h2><div class="restore-works" data-gallery="works">${w.works.map(work =>
      `<figure>${photoButton(work.photo, work.name)}<figcaption><b>${work.name}</b><p>${work.text}</p></figcaption></figure>`).join('')}</div>
    <div class="restore-campus" data-gallery="campus">${w.campus.map(({ photo, caption }) =>
      `<figure>${photoButton(photo, caption)}<figcaption>${caption}</figcaption></figure>`).join('')}</div>
    <div class="restore-address"><p>${w.address}</p><a href="${visit.route}">${visit.label} →</a></div>
    <footer class="restore-sources">${RESTORE.sources}</footer>
  </section>`;
  view.append(page);
  mountRestoreGallery(page, signal, w.title);
}
