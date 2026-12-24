export function parseOperatingRules(v: Record<string, string>, now = Date.now()) {
  const route = v.route?.trim(), from = v.from?.trim(), to = v.to?.trim();
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!route || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(route)) throw Error("Enter a route UUID.");
  if (!from || !to || !time.test(from) || !time.test(to) || to === from) throw Error("Enter different opening and closing times (HH:MM, Karachi). A closing time before the opening time means the next day.");
  const days = (v.days ?? "").split(",").map(x=>x.trim());
  if (!days.length || days.some(x=>!/^[0-6]$/.test(x)) || new Set(days).size !== days.length) throw Error("Enter unique days 0–6, comma-separated (Sunday=0).");
  const waitRaw = v.wait?.trim() ?? "";
  const wait = Number(waitRaw);
  if (!/^\d+$/.test(waitRaw) || wait < 0 || wait > 120) throw Error("Wait estimate must be 0–120 minutes.");
  const source = v.source?.trim(), verified = v.verified?.trim(), expires = v.expires?.trim();
  const checked=Date.parse(verified??""), until=Date.parse(expires??"");
  if (!source || !/^https:\/\/[^\s]+$/.test(source) || !Number.isFinite(checked) || checked > now || !Number.isFinite(until) || until <= now || until>checked+31*24*3600_000) throw Error("Provide an HTTPS evidence source and valid verification/expiry timestamps (maximum 31 days).");
  return {p_route:route,p_from:from,p_to:to,p_days:days.map(Number),p_estimated_wait:wait,p_source:source,p_verified:verified,p_valid_until:expires};
}
