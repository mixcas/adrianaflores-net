/* Temporary live tuning panel for the homepage flock. It mutates
   FlockCore.defaults and, for values that cannot change in place, asks the
   page script to rebuild the simulation. Delete this file and its script tag
   when the feel is settled. */
(function () {
  "use strict";

  const FlockCore = window.FlockCore;
  if (!FlockCore || !FlockCore.defaults) return;

  const settings = FlockCore.defaults;

  // Structural controls are cached by the simulation at create time, so they
  // only take effect after the page rebuilds it.
  const CONTROLS = [
    {
      title: "Cloud",
      items: [
        { key: "cloudRadius", min: 0.05, max: 0.5, step: 0.005 },
        { key: "cloudDepth", min: 0.1, max: 1, step: 0.01 },
        { key: "cloudSpring", min: 0, max: 5, step: 0.05 },
        { key: "cloudSwirl", min: 0, max: 0.4, step: 0.005 },
        { key: "anchorWanderX", min: 0, max: 0.45, step: 0.005 },
        { key: "anchorWanderY", min: 0, max: 0.45, step: 0.005 },
        { key: "migrationWeight", min: 0, max: 1, step: 0.01 },
      ],
    },
    {
      title: "Turbulence",
      items: [
        { key: "turbulence", min: 0, max: 30, step: 0.5 },
        { key: "turbulenceScale", min: 0.002, max: 0.05, step: 0.001 },
        { key: "turbulenceSpeed", min: 0, max: 2, step: 0.01 },
      ],
    },
    {
      title: "Flocking",
      items: [
        { key: "perception", min: 8, max: 80, step: 1, restart: true },
        { key: "separation", min: 2, max: 30, step: 0.5 },
        { key: "separationWeight", min: 0, max: 5, step: 0.05 },
        { key: "alignmentWeight", min: 0, max: 3, step: 0.05 },
        { key: "cohesionWeight", min: 0, max: 3, step: 0.05 },
        { key: "maxNeighbours", min: 1, max: 24, step: 1 },
      ],
    },
    {
      title: "Motion",
      items: [
        { key: "cruiseSpeed", min: 0, max: 150, step: 1 },
        { key: "maxSpeed", min: 10, max: 200, step: 1 },
        { key: "maxForce", min: 10, max: 400, step: 5 },
      ],
    },
    {
      title: "Look",
      items: [
        { key: "cellSize", min: 0.5, max: 8, step: 0.1 },
        { key: "sizeMin", min: 0.1, max: 1, step: 0.01 },
        { key: "alphaMin", min: 0.01, max: 0.8, step: 0.01 },
        { key: "edgeFeather", min: 0, max: 1, step: 0.01 },
      ],
    },
    {
      title: "Edges",
      items: [
        { key: "boundaryMargin", min: 0, max: 0.25, step: 0.005 },
        { key: "boundarySpring", min: 0, max: 10, step: 0.1 },
      ],
    },
    {
      title: "Rebuild",
      note: "Applied when the panel rebuilds the flock.",
      items: [
        { key: "countDesktop", min: 1000, max: 20000, step: 500, restart: true },
        { key: "countSmall", min: 500, max: 10000, step: 100, restart: true },
        { key: "depth", min: 200, max: 1500, step: 10, restart: true },
        { key: "camera", min: 500, max: 3000, step: 10, restart: true },
        { key: "depthDrift", min: 0, max: 40, step: 1, restart: true },
      ],
    },
  ];

  function decimals(step) {
    const text = String(step);
    const dot = text.indexOf(".");
    return dot === -1 ? 0 : text.length - dot - 1;
  }

  function format(value, step) {
    return Number(value).toFixed(decimals(step));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function rebuild() {
    window.dispatchEvent(new CustomEvent("flock:restart"));
  }

  const panel = element("aside", "flock-tune");
  panel.setAttribute("aria-label", "Flock tuning");

  const head = element("div", "flock-tune-head");
  head.appendChild(element("strong", "flock-tune-title", "Flock tuning"));

  const rebuildButton = element("button", "flock-tune-button", "Reshuffle");
  rebuildButton.type = "button";
  rebuildButton.addEventListener("click", rebuild);
  head.appendChild(rebuildButton);

  const hideButton = element("button", "flock-tune-button", "Hide");
  hideButton.type = "button";
  hideButton.addEventListener("click", close);
  head.appendChild(hideButton);
  panel.appendChild(head);

  const body = element("div", "flock-tune-body");
  panel.appendChild(body);

  for (const group of CONTROLS) {
    const section = element("section", "flock-tune-group");
    section.appendChild(element("h2", "flock-tune-group-title", group.title));
    if (group.note) {
      section.appendChild(element("p", "flock-tune-note", group.note));
    }

    for (const item of group.items) {
      const row = element("div", "flock-tune-row");
      const label = element("label", "flock-tune-label", item.key);
      const output = element("output", "flock-tune-value");
      const inputs = element("div", "flock-tune-inputs");
      const range = document.createElement("input");
      const number = document.createElement("input");

      const id = `flock-tune-${item.key}`;
      label.htmlFor = id;
      range.type = "range";
      range.min = String(item.min);
      range.max = String(item.max);
      range.step = String(item.step);
      range.value = String(settings[item.key]);
      range.setAttribute("aria-label", item.key);

      number.type = "number";
      number.id = id;
      number.min = String(item.min);
      number.max = String(item.max);
      number.step = String(item.step);
      number.value = format(settings[item.key], item.step);

      output.textContent = format(settings[item.key], item.step);

      function apply(raw, source) {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed)) return;
        const value = clamp(parsed, item.min, item.max);
        settings[item.key] = value;

        if (source !== range) range.value = String(value);
        if (source !== number) number.value = format(value, item.step);
        output.textContent = format(value, item.step);

        if (item.restart) return;
        // Most values are read live by the simulation; the next frame uses them.
      }

      range.addEventListener("input", () => apply(range.value, range));
      number.addEventListener("input", () => apply(number.value, number));
      if (item.restart) {
        range.addEventListener("change", rebuild);
        number.addEventListener("change", rebuild);
      }

      inputs.appendChild(range);
      inputs.appendChild(number);
      row.appendChild(label);
      row.appendChild(output);
      row.appendChild(inputs);
      section.appendChild(row);
    }

    body.appendChild(section);
  }

  document.body.appendChild(panel);

  const toggle = element("button", "flock-tune-toggle", "Tune flock");
  toggle.type = "button";
  toggle.hidden = true;
  toggle.addEventListener("click", open);
  document.body.appendChild(toggle);

  function open() {
    panel.hidden = false;
    toggle.hidden = true;
  }

  function close() {
    panel.hidden = true;
    toggle.hidden = false;
  }

  function hideAll() {
    panel.hidden = true;
    toggle.hidden = true;
  }

  panel.hidden = true;
  window.addEventListener("flock:started", open);
  window.addEventListener("flock:stopped", hideAll);

  const layer = document.querySelector(".flock-layer");
  if (layer && layer.dataset.running === "true") open();
  else hideAll();
})();
