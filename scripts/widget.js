export const TRJ_SUSPENDED = {
  label: "TRJ non calculable :",
  value: "cote suspendue",
  color: "#6B7280",
};

export function getTRJColor(trj) {
  const trjValue = parseFloat(trj);

  if (trjValue < 80) return "#FF0000"; // Rouge pour TRJ défavorable
  if (trjValue < 90) return "#FFA500"; // Orange pour TRJ correct
  if (trjValue <= 100) return "#008000"; // Vert pour TRJ favorable
  return "#0000FF"; // Bleu pour situation de surebet
}

export function createOrUpdateTRJWidget(trj, options = {}) {
  const label = options.label || "TRJ Calculé :";
  const color = options.color || getTRJColor(trj);
  let widget = document.getElementById("trj-widget");

  if (!widget) {
    widget = document.createElement("div");
    widget.id = "trj-widget";
    widget.style.position = "fixed";
    widget.style.bottom = "20px";
    widget.style.right = "20px";
    widget.style.padding = "10px";
    widget.style.color = "white";
    widget.style.borderRadius = "8px";
    widget.style.boxShadow = "0 2px 10px rgba(0, 0, 0, 0.1)";
    widget.style.zIndex = "1000";
    widget.style.fontSize = "14px";
    document.body.appendChild(widget);
  }

  const content = `${label} ${trj}`;
  if (widget.dataset.trj === content) return;
  widget.dataset.trj = content;
  widget.style.backgroundColor = color;
  widget.textContent = "";

  const strong = document.createElement("strong");
  strong.textContent = label;
  widget.append(strong, ` ${trj}`);
}

export function removeTRJWidget() {
  const widget = document.getElementById("trj-widget");
  if (widget) widget.remove();
}
