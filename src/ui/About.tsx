export function About() {
  return (
    <div className="aboutpage">
      <p className="lead">YDOTCODE puts a short ID into a pattern of dots. Design a label in Studio, print it, scan it with a phone camera, and track it in the Registry.</p>
      <div className="aboutgrid">
        <div>
          <h3>What works today</h3>
          <ul>
            <li>Rectangle labels in any size, with editable dot size and spacing.</li>
            <li>Printing to PDF or SVG at true size, plus a template for hand-drawn labels.</li>
            <li>Phone and laptop camera scanning at roughly 10–30 cm.</li>
            <li>A Lab that tests the scanner on simulated camera views.</li>
          </ul>
        </div>
        <div>
          <h3>Still to come</h3>
          <ul>
            <li>Watermark mode and shapes other than rectangles.</li>
            <li>A shared Registry with accounts. Today it lives in this browser only.</li>
            <li>Real-world accuracy figures from phone and printer tests.</li>
          </ul>
        </div>
        <div>
          <h3>Good to know</h3>
          <ul>
            <li>The dot format is a draft and may change. Keep a record of your IDs.</li>
            <li>Nothing is uploaded. Everything runs on your device.</li>
            <li>A different barcode named “DotCode” already exists, so the name may change.</li>
          </ul>
        </div>
      </div>
      <p className="hint">© 2026 yeshwanthkumardomala. All rights reserved. No copying, redistribution or reuse without written permission.</p>
    </div>
  );
}
