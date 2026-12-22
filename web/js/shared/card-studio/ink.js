export const INK_TOOLS = Object.freeze({
  pen: { width: 3, opacity: 100 },
  pencil: { width: 2, opacity: 65 },
  brush: { width: 10, opacity: 92 },
  marker: { width: 19, opacity: 38 },
});

export const INK_LIMITS = Object.freeze({ strokes: 180, points: 6000, width: 40 });

export function inkData(points) {
  const [x, y] = points;
  let shape = `M${x} ${y}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    shape += `Q${points[i]} ${points[i + 1]} ${(points[i] + points[i + 2]) / 2} ${(points[i + 1] + points[i + 3]) / 2}`;
  }
  // A short segment also renders a dot when the pointer doesn't move.
  const end = points.length > 2 ? points.slice(-2) : [x + .01, y];
  return shape + `L${end[0]} ${end[1]}`;
}
