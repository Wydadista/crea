"use strict";
const BestUI = (() => {
  let rows = [];
  const button = (label, action) => {
    const b = el("button", "", label);
    b.onclick = safe(action);
    return b;
  };
  function sync(data) {
    rows = data;
    const flags = new Map(rows.map((r) => [r.key, r]));
    document.querySelectorAll(".bestFlag").forEach((b) => {
      b.setAttribute(
        "aria-pressed",
        !!flags.get(b.dataset.key)?.[b.dataset.flag],
      );
    });
  }
  async function save(story, flag, range) {
    const episode = $("projectTitle").textContent;
    sync(await studio.bestOf("save", { project, story, episode, flag, range }));
    toast("Archivio Best Of aggiornato");
  }
  function flags(node, story) {
    const key = JSON.stringify([story, null]);
    const row = rows.find((r) => r.key === key);
    for (const [flag, icon, title] of [
      ["star", "⭐", "Preferiti"],
      ["heart", "❤️", "Sempre attuali"],
    ]) {
      const b = button(icon, () => save(story, flag));
      b.className = "bestFlag";
      b.dataset.key = key;
      b.dataset.flag = flag;
      b.title = title;
      b.setAttribute("aria-label", title);
      b.setAttribute("aria-pressed", !!row?.[flag]);
      b.onpointerdown = (e) => e.stopPropagation();
      node.append(b);
    }
  }
  const extract = button("❤️ Salva estratto nell’archivio", async () => {
    $("contextMenu").hidden = true;
    await save(extract.dataset.story, "heart", [
      +$("rangeStart").value,
      +$("rangeEnd").value,
    ]);
  });
  $("contextMenu").prepend(extract);
  function context(story) {
    extract.hidden = !story;
    extract.dataset.story = story;
    extract.textContent =
      "❤️ Salva estratto · " +
      $("rangeStart").value +
      " – " +
      $("rangeEnd").value +
      " s";
    extract.title = "Maiusc + trascina sul righello per scegliere l’intervallo";
  }
  const rail = button("⭐", open);
  rail.append(el("span", "", "Archivio"));
  $("railZip").after(rail);
  safe(async () => sync(await studio.bestOf("list")))();

  async function open() {
    pause();
    sync(await studio.bestOf("list"));
    const d = el("dialog", "newsDialog bestDialog"),
      filters = el("div", "bestFilters"),
      list = el("div", "bestList"),
      selected = new Set(),
      audio = el("audio"),
      error = el("div", "bestError"),
      count = el("strong");
    audio.controls = true;
    const run = (fn) => async () => {
      error.textContent = "";
      try {
        await fn();
      } catch (e) {
        error.textContent = e.message;
      }
    };
    function input(type, label, value = "") {
      const n = el("input");
      n.type = type;
      n.title = n.placeholder = label;
      n.value = value;
      n.oninput = draw;
      return n;
    }
    function choice(label, values) {
      const n = el("select");
      n.add(new Option(label, ""));
      for (const v of new Set(values)) n.add(new Option(v, v));
      n.onchange = draw;
      return n;
    }
    const search = input("search", "Titolo, puntata o note"),
      year = choice(
        "Anno",
        rows
          .map((r) => r.date.slice(0, 4))
          .sort()
          .reverse(),
      ),
      month = choice(
        "Mese",
        Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")),
      ),
      category = choice("Categoria", [
        "Preferiti",
        "Sempre attuali",
        "Estratti",
        "Mai riutilizzati",
      ]),
      collection = choice(
        "Raccolta",
        rows.flatMap((r) => r.collections),
      ),
      min = input("number", "Min (s)"),
      max = input("number", "Max (s)");
    filters.append(search, year, month, category, collection, min, max);
    function update() {
      count.textContent = selected.size + " selezionati";
    }
    function draw() {
      list.replaceChildren();
      for (const r of rows) {
        if (
          ![r.title, r.episode, r.notes, ...r.collections]
            .join(" ")
            .toLowerCase()
            .includes(search.value.toLowerCase()) ||
          !r.date.startsWith(year.value) ||
          (month.value && month.value !== r.date.slice(5, 7)) ||
          (collection.value && !r.collections.includes(collection.value)) ||
          (category.value &&
            ![true, r.star, r.heart, r.range, !r.uses.length][
              category.selectedIndex
            ]) ||
          r.duration < +min.value ||
          (max.value && r.duration > +max.value)
        )
          continue;
        const item = el("article"),
          check = el("input"),
          body = el("div"),
          title = el("b", "", r.title),
          details = el("details");
        title.dir = "auto";
        check.type = "checkbox";
        check.checked = selected.has(r.id);
        check.onchange = () => {
          if (check.checked) selected.add(r.id);
          else selected.delete(r.id);
          update();
        };
        const usage = r.uses.length
          ? (r.uses.some((u) => u.name.startsWith("Best Of")) ? "🔵 " : "🟡 ") +
            r.uses.map((u) => u.name).join(" · ")
          : "🟢 Mai riutilizzato";
        body.append(
          title,
          el(
            "div",
            "hint",
            [r.episode, r.range ? "Estratto" : "", ...r.collections]
              .filter(Boolean)
              .join(" · "),
          ),
          el("small", "", usage),
        );
        const notes = input("text", "Note personali", r.notes),
          groups = input(
            "text",
            "Raccolte separate da virgole",
            r.collections.join(", "),
          ),
          date = input("date", "Data di registrazione", r.date);
        for (const n of [notes, groups, date]) n.oninput = null;
        details.append(
          el("summary", "", "Note, raccolte e data"),
          notes,
          groups,
          date,
          button(
            "Salva",
            run(async () => {
              const collections = [
                ...new Set(
                  groups.value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean),
                ),
              ];
              sync(
                await studio.bestOf("edit", {
                  id: r.id,
                  notes: notes.value,
                  collections,
                  date: date.value,
                }),
              );
              collection.options.length = 1;
              for (const v of new Set(rows.flatMap((x) => x.collections)))
                collection.add(new Option(v, v));
              draw();
            }),
          ),
        );
        body.append(details);
        item.append(
          check,
          el("span", "", (r.star ? "⭐" : "") + (r.heart ? "❤️" : "")),
          body,
          el("span", "", r.date.split("-").reverse().join("/")),
          el("span", "", News.clock(r.duration)),
          button(
            "▶",
            run(async () => {
              audio.src = await studio.bestOf("preview", { id: r.id });
              if (d.open) await audio.play();
            }),
          ),
        );
        list.append(item);
      }
      if (!list.children.length)
        list.append(
          el(
            "p",
            "",
            "Nessun contenuto. Usa ⭐ o ❤️ sulle notizie oppure Maiusc + trascina sul righello e fai clic destro sulla clip.",
          ),
        );
    }
    async function compose(append) {
      let ids = [...selected];
      if (!ids.length) throw Error("Seleziona almeno una notizia.");
      const name = append
        ? $("projectTitle").textContent
        : "Best Of " + (year.value || new Date().getFullYear());
      audio.pause();
      await transitionProject(
        async () => {
          const start = Timeline.total(project.clips);
          const next = await studio.bestOf("compose", {
            ids,
            project: append ? project : null,
          });
          if (append) {
            const accepted=await StoryUI.appended(next);
            if(!accepted.length)return;
            ids=accepted.map(r=>r.archiveId);
            applyAppendedExchange({ project: next, start }, false);
          }
          else {
            await studio.resetProject();
            applyOpened(next, true);
          }
          d.close();
          try {
            sync(await studio.bestOf("used", { ids, name }));
          } catch (e) {
            toast("Cronologia non aggiornata · " + e.message);
          }
        },
        { append },
      );
    }
    const actions = el("div", "bestFilters");
    actions.append(
      count,
      button(
        "Aggiungi alla puntata",
        run(() => compose(true)),
      ),
      button(
        "Crea puntata dalla selezione",
        run(() => compose(false)),
      ),
      audio,
    );
    d.append(
      button("Chiudi", () => d.close()),
      button("Apri cartella per backup", run(async () => {
        const message = await studio.bestOf("folder");
        if (message) throw Error(message);
      })),
      el("h2", "", "⭐ Archivio Best Of"),
      filters,
      list,
      error,
      actions,
    );
    d.onclose = () => {
      audio.pause();
      d.remove();
    };
    document.body.append(d);
    update();
    draw();
    d.showModal();
  }
  return { flags, context };
})();
