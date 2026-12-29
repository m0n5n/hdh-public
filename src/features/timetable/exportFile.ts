// 시간표를 파일로: 그림(PNG)과 캘린더(ics)를 내려받는다. 그림은 이 기기에서 그린다(서버로 보내지 않는다).
import { FIRST_START, LAST_END, lanes, type Day, type PlanEntry } from "@/lib/timetable";
import { hhmm, hours, t } from "./grid";

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** 놓은 과목을 흰 바탕의 주간 표로 그려 내려받는다. 색은 화면 토큰이 아니라 인쇄용 고정 색이다 */
export function saveTimetablePng(
  name: string,
  entries: readonly PlanEntry[],
  days: readonly Day[],
  nameOf: (code: string) => string,
) {
  const canvas = document.createElement("canvas");
  const W = 900;
  const left = 56;
  const top = 40;
  const scale = 0.9;
  const H = top + (LAST_END - FIRST_START) * scale + 16;
  canvas.width = W * 2;
  canvas.height = H * 2;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.scale(2, 2);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, W, H);
  const dw = (W - left - 8) / days.length;
  g.font = "600 13px sans-serif";
  g.fillStyle = "#1f2933";
  days.forEach((d, i) =>
    g.fillText(t.days[d], left + i * dw + dw / 2 - 6, 24),
  );
  g.strokeStyle = "#d9dee5";
  hours.forEach((m) => {
    const y = top + (m - FIRST_START) * scale;
    g.beginPath();
    g.moveTo(left, y);
    g.lineTo(W - 8, y);
    g.stroke();
    g.fillStyle = "#5b6672";
    g.font = "12px sans-serif";
    g.fillText(hhmm(m), 8, y + 4);
  });
  const ls = lanes(
    entries.flatMap((e) =>
      e.meetings.map((m, i) => ({ key: `${e.code}-${i}`, meeting: m })),
    ),
  );
  for (const e of entries)
    e.meetings.forEach((m, i) => {
      const l = ls.get(`${e.code}-${i}`) ?? { col: 0, cols: 1 };
      const x = left + days.indexOf(m.day) * dw + (dw / l.cols) * l.col + 2;
      const y = top + (m.start - FIRST_START) * scale + 1;
      g.fillStyle = "#e8f0fe";
      g.fillRect(x, y, dw / l.cols - 4, (m.end - m.start) * scale - 2);
      g.fillStyle = "#123a75";
      g.font = "600 12px sans-serif";
      g.fillText(nameOf(e.code).slice(0, 10), x + 4, y + 16);
    });
  canvas.toBlob((b) => b && download(name, b));
}
