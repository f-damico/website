(() => {
  const root = document.getElementById('coauthor-explorer');
  if (!root) return;

  const matches = root.querySelector('.coauthors-matches');
  const orbit = root.querySelector('.coauthors-orbit');
  const directory = root.querySelector('.coauthors-directory');
  const details = root.querySelector('.coauthors-details');
  const views = root.querySelector('.coauthors-views');
  const status = root.querySelector('.coauthors-status');
  const additional = document.getElementById('coauthors-additional');
  const MAX_NODES = 14;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function node(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text) item.textContent = text;
    return item;
  }

  function avatar(person) {
    const face = node('span', 'coauthors-face');
    const parts = person.name.trim().split(/\s+/);
    face.textContent = `${parts[0]?.[0] || ''}${parts.length > 1 ? parts.at(-1)[0] : ''}`.toUpperCase();
    face.setAttribute('aria-hidden', 'true');
    if (person.photo) {
      const image = node('img');
      image.alt = '';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.remove(), {once: true});
      image.src = person.photo;
      face.append(image);
    }
    return face;
  }

  const papersLabel = count => `${count} shared ${count === 1 ? 'paper' : 'papers'}`;
  const surname = name => name.match(/(?:Del |De |Di |Van |Von )?\S+$/i)?.[0] || name;

  function link(label, url, className) {
    const anchor = node('a', className, label);
    anchor.href = url;
    if (url.startsWith('https://')) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    return anchor;
  }

  function workList(papers) {
    const list = node('ul', 'coauthors-papers');
    for (const paper of papers) {
      const item = node('li');
      item.append(link(paper.title, paper.url));
      if (paper.year) item.append(node('span', 'coauthors-paper-year', String(paper.year)));
      list.append(item);
    }
    return list;
  }

  function render({owner, people, additional_papers: extraPapers}) {
    if (extraPapers.length) {
      additional.querySelector('summary').textContent = `Additional works from Google Scholar (${extraPapers.length})`;
      additional.querySelector('.coauthors-extra-list').append(workList(extraPapers));
      additional.hidden = false;
    }
    if (!people.length) {
      status.textContent = 'Coauthors will appear here when joint publications are listed.';
      return;
    }
    const drawn = people.slice(0, MAX_NODES);
    const layout = [[50,10],[66,15],[81,25],[91,39],[91,62],[81,76],[66,85],
      [50,87],[34,85],[19,76],[9,62],[9,39],[19,25],[34,15]];
    const rings = drawn.map((_, index) => layout[Math.round(index * MAX_NODES / drawn.length)]);
    const paths = document.createElementNS(SVG_NS, 'svg');
    paths.setAttribute('aria-hidden', 'true');
    const edges = [];
    const graphButtons = [];
    const listButtons = [];

    function select(index) {
      for (const [i, button] of listButtons.entries()) button.setAttribute('aria-pressed', String(i === index));
      for (const [i, button] of graphButtons.entries()) {
        button.setAttribute('aria-pressed', String(i === index));
        edges[i].classList.toggle('is-selected', i === index);
      }
      const person = people[index];
      const label = node('div', 'coauthors-selected-label');
      const name = node('strong', '', person.name);
      label.append(name, node('span', '', papersLabel(person.papers.length)));
      if (person.profile) label.append(link('Google Scholar ↗', person.profile, 'coauthors-profile'));
      const top = node('div', 'coauthors-selected');
      top.append(avatar(person), label);
      details.replaceChildren(top, workList(person.papers));
    }

    for (const [i, [x, y]] of rings.entries()) {
      const person = people[i];
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', '50%');
      line.setAttribute('y1', '46%');
      line.setAttribute('x2', `${x}%`);
      line.setAttribute('y2', `${y}%`);
      line.style.strokeWidth = Math.min(1 + .48 * (person.papers.length - 1), 4.5);
      edges.push(line);
      paths.append(line);
      const button = node('button', 'coauthors-node');
      button.type = 'button';
      button.setAttribute('aria-label', `${person.name}, ${papersLabel(person.papers.length)}`);
      button.style.setProperty('--coauthor-x', `${x}%`);
      button.style.setProperty('--coauthor-y', `${y}%`);
      button.append(avatar(person), node('span', 'coauthors-node-name', surname(person.name)));
      button.addEventListener('click', () => select(i));
      graphButtons.push(button);
      orbit.append(button);
    }
    const center = link(owner.name, owner.profile, 'coauthors-center');
    center.replaceChildren(avatar(owner), node('span', 'coauthors-node-name', owner.name));
    orbit.prepend(paths, center);

    for (const [i, person] of people.entries()) {
      const button = node('button', 'coauthors-card');
      button.type = 'button';
      const label = node('span', 'coauthors-card-label');
      label.append(node('strong', '', person.name), node('span', '', papersLabel(person.papers.length)));
      button.append(avatar(person), label);
      button.addEventListener('click', () => select(i));
      listButtons.push(button);
      directory.append(button);
    }

    const label = root.querySelector('.coauthors-orbit-legend');
    label.textContent = people.length > MAX_NODES
      ? `Showing ${MAX_NODES} of ${people.length} coauthors. The directory includes everyone.`
      : 'Thicker lines indicate more shared papers.';
    views.addEventListener('click', event => {
      const button = event.target.closest('button[data-view]');
      if (!button) return;
      root.dataset.view = button.dataset.view;
      for (const option of views.querySelectorAll('button')) option.setAttribute('aria-pressed', String(option === button));
    });
    select(0);
    root.classList.add('is-ready');
    matches.textContent = `${people.length} ${people.length === 1 ? 'coauthor' : 'coauthors'}`;
    status.hidden = true;
  }

  async function load() {
    try {
      const response = await fetch(root.dataset.src);
      if (!response.ok) throw new Error(`Coauthor data returned ${response.status}`);
      render(await response.json());
    } catch (error) {
      status.textContent = 'The coauthorship map is temporarily unavailable.';
      console.error(error);
    }
  }

  load();
})();

