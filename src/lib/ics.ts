import type { CalendarEvent } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

function parseIcsDateTime(raw: string): { date: string; time: string | null } | null {
  const val = raw.trim();
  const match = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!match) return null;
  if (match[4] && match[7]) {
    // Waktu UTC (akhiran Z, format ekspor Google Calendar) → jam lokal
    const d = new Date(
      Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +(match[6] ?? 0)),
    );
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  }
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const time = match[4] && match[5] ? `${match[4]}:${match[5]}` : null;
  return { date, time };
}

export function parseIcsEvents(icsContent: string): CalendarEvent[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: CalendarEvent[] = [];
  let inEvent = false;
  let uid = "";
  let summary = "";
  let dtstart = "";
  let dtend = "";
  let location = "";

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      uid = "";
      summary = "";
      dtstart = "";
      dtend = "";
      location = "";
      continue;
    }
    if (line === "END:VEVENT") {
      if (inEvent && dtstart) {
        const startParsed = parseIcsDateTime(dtstart);
        const endParsed = dtend ? parseIcsDateTime(dtend) : null;
        if (startParsed) {
          events.push({
            id: `ics-${uid || `${startParsed.date}-${events.length}`}`,
            title: summary || "(Acara Kalender)",
            date: startParsed.date,
            start_time: startParsed.time,
            end_time: endParsed?.time ?? null,
            source: "local",
            location: location || null,
            description: "Diimpor dari file .ics",
          });
        }
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).split(";")[0].toUpperCase();
    const valPart = line
      .slice(colonIdx + 1)
      .replace(/\\n/g, "\n")
      .replace(/\\,/g, ",")
      .replace(/\\;/g, ";");

    if (keyPart === "UID") uid = valPart;
    else if (keyPart === "SUMMARY") summary = valPart;
    else if (keyPart === "DTSTART") dtstart = valPart;
    else if (keyPart === "DTEND") dtend = valPart;
    else if (keyPart === "LOCATION") location = valPart;
  }

  return events;
}
