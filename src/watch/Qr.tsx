// A QR code drawn as an SVG (qrcode-generator, MIT). Only screens that show one load it.
import qrcode from 'qrcode-generator';

export default function Qr({ text, label = 'QR code' }: { text: string; label?: string }) {
  const q = qrcode(0, 'L');
  q.addData(text);
  q.make();
  return <div className="wq-code" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }} />;
}
