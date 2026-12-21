window.StoryUI = (() => {
  const E = StoryEdits;
  async function photoAction(action, many) {
    $("contextMenu").hidden = true;
    pause();
    const c = first(),
      original = project;
    let files = [];
    if (action !== "fill") {
      const data = await studio.pickPhotos(many);
      if (!data?.media?.length && !data?.errors?.length) return;
      if (data.errors.length) throw Error(data.errors[0]);
      files = data.media.sort((a, b) =>
        a.name.localeCompare(b.name, "it", { numeric: true }),
      );
      for (const m of files) {
        const img = new Image();
        img.src = m.url;
        await img.decode();
      }
    }
    const next = E.editPhoto(original, c.id, action, files);
    if (files.length && !(await pointerPreview.prepare(next.project, files)))
      return;
    if (project !== original) throw Error("Montaggio cambiato. Riprova.");
    checkpoint();
    project = next.project;
    selection = new Set([next.id]);
    previewFocus = next.id;
    resetPlayers();
    render();
  }
  const options = [
    ["replace", "Sostituisci foto…"],
    ["before", "Aggiungi foto prima…"],
    ["after", "Aggiungi foto dopo…"],
    ["after", "Inserisci più foto dopo…", true],
    ["fill", "Elimina foto e riempi lo spazio"],
  ];
  const buttons = options.map(([action, label, many = false]) => {
    const b = el("button", "photo-command", label);
    b.hidden = true;
    b.dataset.photo = many ? "multiple" : action;
    b.onclick = safe(() => photoAction(action, many));
    b.title =
      action === "fill"
        ? "Estendi una foto adiacente dello stesso tema"
        : action === "replace"
          ? "Conserva durata, posizione e collegamenti"
          : "Dividi la durata della foto corrente in parti uguali";
    return b;
  });
  $("contextMenu").prepend(...buttons);
  function context(c) {
    const show = E.photo(project, c);
    for (const b of buttons) b.hidden = !show;
    $("contextMenu").scrollTop = 0;
  }

  // Check only live rows and those accepted earlier in this batch.
  async function approve(p, rows, saved = false) {
    const active = News.rows(project).map((r) => E.descriptor(project, r));
    const accepted = [];
    for (const r of rows) {
      const incoming = E.descriptor(p, r, saved);
      const matches = active
        .map((other) => ({ other, reason: E.match(incoming, other) }))
        .filter((x) => x.reason);
      const hit =
        matches.find((x) => x.reason.startsWith("Stessa")) || matches[0];
      if (hit) {
        pause();
        const { other, reason } = hit;
        const where =
          other.start == null
            ? "nella stessa selezione"
            : "in timeline a " + News.clock(other.start);
        const batch = rows.length > 1;
        const choice = await showAppDialog({
          title: "Possibile doppione",
          message:
            "«" +
            r.title +
            "» corrisponde a «" +
            other.title +
            "» " +
            where +
            ".",
          detail: reason + ". Vuoi inserire comunque questa notizia?",
          buttons: batch
            ? ["Salta questa", "Inserisci comunque", "Annulla tutto"]
            : ["Annulla", "Inserisci comunque"],
          defaultId: 0,
          cancelId: batch ? 2 : 0,
        });
        if (choice === 2) return [];
        if (choice !== 1) continue;
      }
      incoming.start = null;
      active.push(incoming);
      accepted.push(r);
    }
    return accepted;
  }
  async function appended(p) {
    const current = new Set(project.news?.map((r) => r.id));
    const incoming = p.news.filter((r) => !current.has(r.id));
    const accepted = await approve(p, incoming);
    if (accepted.length) E.skipAppended(project, p, incoming, accepted);
    if (accepted.length && !(await pointerPreview.prepare(p))) return [];
    return accepted;
  }
  async function confirmExisting(r, move) {
    pause();
    const at = News.span(News.clips(project, r)).start;
    const answer = await showAppDialog({
      title: "Notizia già in timeline",
      message: "«" + r.title + "» è già presente a " + News.clock(at) + ".",
      detail: move
        ? "Puoi spostarla senza creare una seconda copia."
        : "Vuoi incollarne una copia?",
      buttons: [
        "Annulla",
        "Vai alla notizia",
        move ? "Sposta qui" : "Incolla comunque",
      ],
      defaultId: 0,
      cancelId: 0,
    });
    if (answer === 1) seek(at);
    return answer === 2;
  }
  return { context, approve, appended, confirmExisting };
})();
