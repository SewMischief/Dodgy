/** The top line, as on Dodgy's own pages: the logo, the title, and a green way back under it. */
export default function Head({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="w-head">
      <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={44} height={44} />
      <div>
        <h1>{title}</h1>
        {onBack && <button className="w-back" onClick={onBack}>‹ Games</button>}
      </div>
    </header>
  );
}
