/** Today's date where the browser is, as YYYY-MM-DD, to compare with dates that carry no time */
export function localToday(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
