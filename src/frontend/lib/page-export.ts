const STYLES = `
  body { font-family: Calibri, "Segoe UI", Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #000; }
  h1 { font-size: 20pt; } h2 { font-size: 16pt; } h3 { font-size: 13pt; } h4 { font-size: 11pt; }
  h1.page-title { font-size: 26pt; margin: 0 0 14pt; }
  img { max-width: 100%; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #999; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #eef2f7; }
  blockquote { margin-left: 0; padding-left: 12pt; border-left: 3px solid #bbb; }
  pre, code { font-family: Consolas, "Courier New", monospace; font-size: 10pt; }
  pre { padding: 8pt; background: #f3f5f8; white-space: pre-wrap; }
  ul.checklist { list-style: none; padding-left: 0; } ul.checklist p { display: inline; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** The page as a stand-alone document, without anything only the editor understands. */
function toDocument(title: string, html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");

  doc.querySelectorAll('ul[data-type="taskList"]').forEach((list) => list.classList.add("checklist"));
  doc.querySelectorAll('li[data-type="taskItem"]').forEach((item) => {
    item.querySelector(":scope > label")?.replaceWith(item.getAttribute("data-checked") === "true" ? "☑ " : "☐ ");
    const body = item.querySelector(":scope > div");
    body?.replaceWith(...body.childNodes);
  });
  // Word doesn't know <mark>
  doc.querySelectorAll("mark").forEach((mark) => {
    const span = doc.createElement("span");
    span.style.backgroundColor = mark.style.backgroundColor || "#fff3a3";
    span.append(...mark.childNodes);
    mark.replaceWith(span);
  });
  doc.querySelectorAll("[data-page-break]").forEach((el) => {
    const br = doc.createElement("br");
    br.setAttribute("style", "page-break-before: always; break-before: page; clear: both");
    const holder = doc.createElement("div");
    holder.setAttribute("style", "break-after: page");
    holder.append(br);
    el.replaceWith(holder);
  });
  doc.querySelectorAll("a[href^='/']").forEach((a) => a.setAttribute("href", window.location.origin + a.getAttribute("href")));

  const heading = doc.createElement("h1");
  heading.className = "page-title";
  heading.textContent = title;
  doc.body.prepend(heading);
  doc.title = title;

  return `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8">${doc.head.innerHTML}
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
<style>${STYLES}</style></head><body>${doc.body.innerHTML}</body></html>`;
}

/** Downloads the page as a file that Word opens and can edit. */
export function downloadForWord(title: string, html: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff", toDocument(title, html)], { type: "application/msword" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Page"}.doc`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Prints only the page, without the app around it. The print window can also save it as a PDF. */
export function printPage(title: string, html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  frame.srcdoc = toDocument(title, html);
  // Fires once the pictures have loaded
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return frame.remove();
    view.onafterprint = () => setTimeout(() => frame.remove());
    view.focus();
    view.print();
  };
  document.body.append(frame);
}
