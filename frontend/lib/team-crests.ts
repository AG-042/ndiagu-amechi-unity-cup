type Crest = { initials: string; ink: string; accent: string };

const cupCrests: Readonly<Record<string, Crest>> = {
  "nwamaka agah": { initials: "NA", ink: "#6E2D55", accent: "#F6C6DE" },
  "chief mario": { initials: "CM", ink: "#84351E", accent: "#FFD3A7" },
  "edu china": { initials: "EC", ink: "#1C5C43", accent: "#BDEDD2" },
  "jp nnamchi": { initials: "JP", ink: "#233F75", accent: "#BBD7FF" },
  "yougos": { initials: "YG", ink: "#694707", accent: "#FFE19B" },
  "nonny fg": { initials: "NF", ink: "#4C377B", accent: "#DECFFF" },
};

export function getTeamCrest(name: string): Crest {
  const key = name.toLowerCase().trim().replace(/\s+/g, " ").replace(/^(?:late )?mrs\.? /, "");
  if (Object.hasOwn(cupCrests, key)) return cupCrests[key];
  const initials = /^(?:winner|runner-up|loser|tbd|teams? to be)\b/i.test(key)
    ? "·"
    : (key.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 2).map((word) => [...word][0].toUpperCase()).join("") || "·";
  return { initials, ink: "#3F574C", accent: "#CFDFD5" };
}
