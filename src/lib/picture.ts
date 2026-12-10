/** Puts a title bar (tournament name, dates and place) above a field picture. */
export async function framePicture(url: string, title: string, sub: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
  const head = Math.round(img.width * 0.07);
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height + head;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#10251a';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, head);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  const pad = head * 0.4;
  ctx.font = `800 ${Math.round(head * 0.42)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(title, pad, sub ? head * 0.38 : head * 0.5, c.width - pad * 2);
  if (sub) {
    ctx.fillStyle = '#b9d6c2';
    ctx.font = `600 ${Math.round(head * 0.26)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(sub, pad, head * 0.75, c.width - pad * 2);
  }
  ctx.fillStyle = '#ffffff99';
  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.round(head * 0.24)}px system-ui, -apple-system, sans-serif`;
  ctx.fillText('Dodgy', c.width - pad, head * 0.5);
  return c.toDataURL('image/png');
}
