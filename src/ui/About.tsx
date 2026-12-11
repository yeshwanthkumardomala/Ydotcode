export function About() {
  return (
    <section className="card wide">
      <h2>About YDOTCODE</h2>
      <p>Draft 1 — experimental. A label of dots that carries a short ID, with an editor, a scanner, a test lab and a registry in one app.</p>
      <ul>
        <li>Rectangle labels only; watermark mode is not built yet.</li>
        <li>The marker format (YPS-001) is an unfinished draft and may change. Print IDs you can regenerate.</li>
        <li>Everything runs in your browser. Nothing is uploaded. The Registry is stored on this device only.</li>
        <li>Accuracy numbers come from simulations. Real phone and print tests are still needed.</li>
        <li>A different barcode called “DotCode” already exists; the name may change.</li>
      </ul>
      <p className="hint">© 2026 yeshwanthkumardomala. All rights reserved. No copying, redistribution or reuse without written permission.</p>
    </section>
  );
}
