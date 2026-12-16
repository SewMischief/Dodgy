# Paintball physics deck: review package v5.3

The data, slide text, talking notes, slide pictures, animations, and scripts behind the paintball physics slide deck (64 slides). It is reference material only; nothing here is part of the Dodgy app.

Start here:
- [0-READ-ME-FIRST.md](0-READ-ME-FIRST.md): what's in each folder, and the model in one place.
- [WHAT-CHANGED-v5.3.md](WHAT-CHANGED-v5.3.md): short summary of every change since v1.
- [CHANGES-since-v1.md](CHANGES-since-v1.md): the full change log (C1 to C49).
- [5-deck-text-and-pictures/slide-text.md](5-deck-text-and-pictures/slide-text.md): every word on every slide.
- [5-deck-text-and-pictures/talking-notes.md](5-deck-text-and-pictures/talking-notes.md): the speaker notes.
- [1-shot-data/README.txt](1-shot-data/README.txt): what each data file holds.

Raw file links (for AIs that read plain text): replace `blob` with `raw`, or use https://raw.githubusercontent.com/SewMischief/Dodgy/main/docs/physics-deck/<path>.

In the app: Library › Physics deck shows these slides, words, and talking notes, and `src/physics/` reads the shot data (`ballistics.ts` works out any shot with the same model; `deckData.ts` loads the tables in 1-shot-data). After a new package lands here, run `python3 scripts/build-deck.py` to refresh `public/deck/`.
