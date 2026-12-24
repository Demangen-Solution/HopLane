// A response may update inputs only if no newer edit, use, close, account
// change, or extraction has superseded the request.
export function createLatestRequest() {
  let generation = 0;
  return {
    begin: () => ++generation,
    invalidate: () => { generation++; },
    isCurrent: (ticket: number) => generation === ticket,
  };
}
