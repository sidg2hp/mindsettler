// For an authorised test calendar only. Deliberately unreachable from the public server.
export function calendarAdapter(token: string, calendar: string, send = fetch) {
  const base =
    "https://www.googleapis.com/calendar/v3/calendars/" +
    encodeURIComponent(calendar) +
    "/events";
  async function call(path: string, method = "GET", payload?: object) {
    const response = await send(base + path, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (method === "DELETE" && [204, 404, 410].includes(response.status))
      return;
    if (response.status === 409 && method === "POST") return null;
    if (!response.ok) throw Error("Calendar request failed " + response.status);
    return response.json();
  }
  return async (
    id: string,
    start: Date,
    action: "book" | "move" | "cancel" | "poll",
  ) => {
    const key = id.replaceAll("-", "");
    const path = "/" + key;
    if (action === "cancel") return call(path + "?sendUpdates=none", "DELETE");
    const times = {
      start: { dateTime: start.toISOString() },
      end: { dateTime: new Date(+start + 1800000).toISOString() },
    };
    const options = "?conferenceDataVersion=1&sendUpdates=none";
    const event =
      action === "book"
        ? await call(options, "POST", {
            id: key,
            ...times,
            summary: "Demo appointment",
            conferenceData: {
              createRequest: {
                requestId: key,
                conferenceSolutionKey: { type: "hangoutsMeet" },
              },
            },
          })
        : action === "move"
          ? await call(path + options, "PATCH", times)
          : null;
    const result = event ?? (await call(path));
    return (
      result.hangoutLink ??
      result.conferenceData?.createRequest?.status?.statusCode ??
      "pending"
    );
  };
}
