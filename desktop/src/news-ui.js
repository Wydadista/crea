"use strict";
(() => {
  const N = News,
    T = Timeline,
    rail = el("button", "", "📦"),
    pane = el("div"),
    list = el("div", "zipList"),
    tools = el("div"),
    collapsed = new Set();
  rail.id = "railZip";
  rail.append(el("span", "", "Notizie"));
  $("railElements").after(rail);
  pane.id = "zipPanel";
  pane.hidden = true;
  $("mediaPanel").before(pane);
  const panel = libraryPanel;
  libraryPanel = function (elements) {
    panel(elements);
    pane.hidden = true;
    rail.classList.remove("active");
  };
  rail.onclick = () => {
    libraryPanel(false);
    $("mediaPanel").hidden = true;
    $("railMedia").classList.remove("active");
    rail.classList.add("active");
    pane.hidden = false;
    paint();
  };
  function btn(label, fn, tip = label) {
    const b = el("button", "", label);
    b.title = tip;
    b.onclick = safe(fn);
    return b;
  }
  function select(options, value, change) {
    const s = el("select");
    for (const [k, v] of options) s.add(new Option(v, k));
    s.value = value || "";
    s.onchange = safe(() => change(s.value));
    return s;
  }
  function popup(button, menu, label) {
    menu.popover = "auto";
    menu.classList.add("newsPopup");
    menu.setAttribute("aria-label", label);
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-expanded", "false");
    button.title = label;
    button.onclick = (e) => {
      e.stopPropagation();
      if (menu.matches(":popover-open")) return menu.hidePopover();
      menu.showPopover({ source: button });
      const box = button.getBoundingClientRect();
      const left =
        box.right + 6 + menu.offsetWidth < innerWidth
          ? box.right + 6
          : box.left - menu.offsetWidth - 6;
      menu.style.left = Math.max(6, left) + "px";
      menu.style.top =
        Math.max(6, Math.min(box.top, innerHeight - menu.offsetHeight - 8)) +
        "px";
      menu.querySelector("button,select")?.focus();
    };
    menu.ontoggle = () =>
      button.setAttribute(
        "aria-expanded",
        String(menu.matches(":popover-open")),
      );
    menu.addEventListener(
      "click",
      (e) => {
        if (e.target.closest("button") && menu.matches(":popover-open"))
          menu.hidePopover();
      },
      true,
    );
    menu.addEventListener("change", () => menu.hidePopover());
    menu.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        menu.hidePopover();
        button.focus();
      }
      e.stopPropagation();
    });
  }
  window.compactMenu = popup;
  const search = el("input");
  search.placeholder = "Cerca notizia…";
  search.oninput = () => paint();
  let mode = "library",
    sort = "date";
  const orderBy = select(
    [
      ["date", "Importazione"],
      ["title", "Titolo"],
      ["duration", "Durata"],
    ],
    "date",
    (v) => {
      sort = v;
      paint();
    },
  );
  const tabs = el("div", "newsActions"),
    library = btn("Raccolta", () => {
      mode = "library";
      paint();
    }),
    line = btn("Scaletta", () => {
      mode = "order";
      paint();
    });
  const more = el("button", "newsMore", "⋯");
  const expand = btn(
    "⤢",
    () => {
      const on = pane.classList.toggle("zipWide");
      expand.textContent = on ? "↙" : "⤢";
      expand.title = on ? "Riduci raccolta" : "Allarga raccolta";
      expand.setAttribute("aria-pressed", String(on));
    },
    "Allarga raccolta",
  );
  expand.id = "zipExpand";
  tabs.append(library, line, expand, more);
  popup(more, tools, "Strumenti della puntata");
  const imp = btn(
    "＋ ZIP",
    () => importWorkZip(true, true),
    "Importa uno o più ZIP nella raccolta",
  );
  imp.className = "import";
  const direct = btn(
    "ZIP → Timeline",
    () => importWorkZip(true),
    "Importa e monta subito tutti gli ZIP selezionati",
  );
  direct.className = "primary";
  const imports = el("div", "newsActions");
  imports.append(imp, direct);
  const smart = btn("⚡ Importa", () => {}),
    choices = el("div");
  popup(smart, choices, "Importazione intelligente");
  imports.append(smart, choices);
  choices.append(
    btn("Audio e immagini…", () => wizard(studio.importMedia())),
    btn("Importa cartella…", () => wizard(studio.smartFolder())),
    btn("Crea da registrazione…", () => {
      if (selection.size) return convertSelection();
      const sources = project.clips.filter(c =>
        ["audio","video"].includes(mediaOf(c)?.kind) &&
        !c.story && !c.broadcast && !c.stingerId
      ).sort((a,b) => a.start-b.start);
      if (!sources.length) throw Error("Aggiungi una registrazione audio o video alla timeline.");
      const d = dialog("Scegli una registrazione");
      d.append(el("p","hint","Per creare una sola notizia da più spezzoni, selezionali prima nella timeline."));
      for (const c of sources)
        d.append(btn(N.clock(c.start)+" · "+mediaOf(c).name+" · "+N.clock(T.duration(c)), () => {
          d.close();
          convert([c.id]);
        }));
    }),
  );
  const distribute = btn("Distribuisci immagini…", () => {
    $("contextMenu").hidden = true;
    return spread(first());
  });
  distribute.id = "smartSpread";
  $("contextMenu").prepend(distribute);
  function convert(ids) {
    $("contextMenu").hidden = true;
    pause();
    const cs = N.conversionClips(project, ids);
    const first = cs.find(c => ["video","audio"].includes(mediaOf(c).kind));
    const d = dialog("Trasforma in notizia");
    d.id = "convertDialog";
    const name = el("input"), error = el("p", "smartWarn");
    name.id = "storyName";
    name.maxLength = 200;
    name.dir = "auto";
    name.setAttribute("aria-label","Nome della notizia");
    name.value = mediaOf(first).name.replace(/\.[^.]+$/, "").slice(0,200);
    const submit = btn("Crea notizia", async () => {
      try {
        let story;
        if (!await addStory(p => { story = N.fromTimeline(p,ids,name.value); })) return;
        d.close();
        resetView();
        rail.click();
        list.querySelector('[data-story="' + story.id + '"]')?.scrollIntoView({block:"nearest"});
        toast("Notizia creata · " + story.title);
      } catch (e) { error.textContent = e.message; }
    });
    submit.className = "primary";
    d.append(el("p","hint",cs.length+" clip · "+N.clock(N.span(cs).d)+
      " · Il montaggio resta nella posizione attuale. Video e audio restano insieme."),
      el("label","","Nome della notizia"), name, error, submit);
    d.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Enter" && e.target === name && !e.isComposing) {
        e.preventDefault();
        submit.click();
      }
    });
    name.focus();
    name.select();
  }
  const convertSelection = () => convert([...selection]);
  const convertButton = btn("Trasforma in notizia…", convertSelection);
  convertButton.id = "convertStory";
  $("contextMenu").prepend(convertButton);
  $("makeStory").onclick = safe(convertSelection);
  function spread(c) {
    return wizard(studio.importMedia(), c);
  }
  window.addEventListener(
    "drop",
    safe(async (e) => {
      if (
        !e.dataTransfer.files.length ||
        document.querySelector("dialog[open]")
      )
        return;
      const files = [...e.dataTransfer.files];
      const mixed =
        files.some((f) => /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)) &&
        files.some((f) => /\.(png|jpe?g|webp|bmp)$/i.test(f.name));
      if (
        e.shiftKey ||
        (!pane.contains(e.target) &&
          (!mixed || $("mediaPanel").contains(e.target)))
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      await wizard(
        studio.importPaths(
          files.map((f) => studio.filePath(f)).filter(Boolean),
        ),
      );
    }),
    true,
  );
  async function wizard(request, source) {
    const batch = await request;
    if (!batch || (!batch.media.length && !batch.errors.length)) return;
    pause();
    const all = [],
      problems = [];
    async function read(data) {
      if (!data) return;
      problems.push(...data.errors.map((e) => e.split("\n")[0].slice(0, 140)));
      for (const m of data.media.sort((a, b) =>
        a.name.localeCompare(b.name, "it", { numeric: true }),
      )) {
        if (all.some((x) => x.path === m.path)) continue;
        if (m.kind === "image") {
          const img = new Image();
          img.src = m.url;
          try {
            await img.decode();
          } catch {
            problems.push(m.name + " · immagine illeggibile");
            continue;
          }
        } else if (m.kind !== "audio" || source) {
          problems.push(m.name + " · ignorato");
          continue;
        }
        all.push(m);
      }
    }
    await read(batch);
    const d = dialog(
      source ? "Distribuisci immagini" : "Importazione intelligente",
    );
    d.classList.add("smartNews");
    d.addEventListener("keydown", (e) => e.stopPropagation());
    const name = el("input"),
      audioBox = el("div"),
      grid = el("div", "smartGrid"),
      notes = el("p", "smartWarn"),
      info = el("p"),
      error = el("p", "smartWarn");
    const prior = source && project.news?.find((r) => r.id === source.story);
    let audio, overlay;
    name.maxLength = 200;
    name.dir = "auto";
    name.placeholder = "Nome della notizia";
    name.value = prior?.title || "";
    function check(text) {
      const box = el("input"),
        row = el("label", "", text);
      box.type = "checkbox";
      box.checked = true;
      row.append(box);
      d.append(row);
      return box;
    }
    const addMore = btn("＋ Aggiungi file", async () => {
      const data = await studio.importMedia();

      await read(data);
      draw();
    });
    d.append(
      name,
      audioBox,
      info,
      grid,
      notes,
      addMore,
      el(
        "p",
        "hint",
        "I file restano nella cartella originale. Per sostituire una foto illeggibile, aggiungi una copia valida.",
      ),
    );
    const even = check("Distribuisci le foto su tutta la voce"),
      linked = check("Mantieni le clip collegate"),
      stretch = check("Adatta il titolo alla voce");
    const ok = btn(
      source ? "Applica alla voce" : "Aggiungi alla timeline",
      async () => {
        try {
          let v;
          if (!await addStory((p) => {
            v = N.compose(p, {
              source: source?.id,
              audio,
              photos: pictures(),
              overlay,
              title: name.value,
              linked: linked.checked,
              even: even.checked,
              stretch: stretch.checked,
              seconds: workspacePrefs.imageDuration,
            });
          })) return;
          d.close();
          resetView();
          rail.click();
          jump(v.start);
        } catch (e) {
          error.textContent = e.message;
        }
      },
    );
    ok.className = "primary";
    d.append(error, ok);
    if (!source)
      d.append(
        btn("Solo Media", async () => {
          d.close();
          await imported({ media: all, errors: problems });
        }),
      );
    const pictures = () =>
      all.filter((m) => m.kind === "image" && m !== overlay);
    function draw() {
      const voices = all.filter((m) => m.kind === "audio");
      audioBox.replaceChildren();
      if (!source) {
        if (voices.length === 1) audio = voices[0];
        if (voices.length > 1)
          audioBox.append(
            select(
              [["", "Scegli una voce"], ...voices.map((m) => [m.id, m.name])],
              audio?.id,
              (id) => {
                audio = voices.find((m) => m.id === id);
                name.value = "";
                draw();
              },
            ),
          );
      }
      const voice = source ? mediaOf(source) : audio;
      if (voice && !name.value) name.value = voice.name.replace(/\.[^.]+$/, "");
      audioBox.append(
        el(
          "p",
          "",
          voice
            ? "🎙 " +
                voice.name +
                " · " +
                N.clock(source ? T.duration(source) : audio.duration)
            : "Seleziona un audio per continuare.",
        ),
      );
      grid.replaceChildren();
      const images = all.filter((m) => m.kind === "image");
      if (overlay === undefined)
        overlay = images.find((m) =>
          /^(titolo|title|overlay|عنوان)([ ._-]|$)/i.test(m.name),
        );
      const pics = pictures();
      info.textContent =
        pics.length +
        " foto · " +
        (overlay ? "Titolo: " + overlay.name : "Titolo facoltativo");
      for (const m of images) {
        const row = el("div"),
          img = el("img"),
          caption = el("span", "", m.name);
        img.src = m.url;
        caption.title = m.name;
        row.append(img, caption);
        if (m !== overlay)
          for (const dir of [-1, 1]) {
            const other = pics[pics.indexOf(m) + dir];
            const move = btn(
              dir < 0 ? "↑" : "↓",
              () => {
                const a = all.indexOf(m),
                  b = all.indexOf(other);
                [all[a], all[b]] = [other, m];
                draw();
              },
              dir < 0 ? "Anticipa" : "Posticipa",
            );
            move.disabled = !other;
            row.append(move);
          }
        row.append(
          btn(m === overlay ? "Usa come foto" : "Titolo", () => {
            overlay = m === overlay ? null : m;
            draw();
          }),
          btn(
            "×",
            () => {
              all.splice(all.indexOf(m), 1);
              if (m === overlay) overlay = null;
              draw();
            },
            "Rimuovi",
          ),
        );
        grid.append(row);
      }
      notes.textContent =
        problems.join(" · ") ||
        (!all.length ? "Nessun file utilizzabile. Aggiungi i file qui." : "");
      ok.disabled = !voice || !!(source && !images.length);
      stretch.disabled = !overlay;
      even.disabled = !pics.length;
    }
    draw();
  }

  const stats = el("div", "zipStats"),
    actions = el("div", "newsActions"),
    filters = el("div", "zipFilters");
  filters.append(search, orderBy);
  pane.append(tabs, imports, filters, actions, list, stats, tools);
  list.addEventListener("scroll", () =>
    list.querySelector(":popover-open")?.hidePopover(),
  );
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      !pane.hidden &&
      pane.classList.contains("zipWide") &&
      !document.querySelector("dialog[open],:popover-open")
    )
      expand.click();
  });
  function resetView() {
    mode = "library";
    search.value = "";
    list.scrollTop = 0;
  }
  function apply(fn, layout = false) {
    pause();
    const p = clone(project),
      order = N.rows(p);
    if (!order.length)
      p.newsStart = T.total(p.clips.filter((c) => !c.broadcast));
    fn(p, order);
    if (layout) N.schedule(p, order);
    if (!T.canPlace([], p.clips))
      throw Error("Traccia occupata. Sposta le clip esterne alla scaletta.");
    T.validate(p);
    checkpoint();
    project = p;
    selection.clear();
    resetPlayers();
    time = Math.min(time, T.total(p.clips));
    render();
    paint();
    for (const m of p.media) if (!waves.has(m.id)) requestWave(m);
  }
  function find(p, id) {
    return p.news.find((r) => r.id === id);
  }
  function ordered(fn) {
    apply((p, a) => {
      const locked = a.map((r) => (r.locked ? r.id : null));
      fn(p, a);
      if (locked.some((id, i) => id && a[i]?.id !== id))
        throw Error("Sblocca prima la posizione fissa.");
    }, true);
  }
  async function addStory(edit) {
    const p=clone(project);
    if(!N.rows(p).length)p.newsStart=T.total(p.clips.filter(c=>!c.broadcast));
    edit(p);
    const fresh=p.news.slice(project.news?.length||0);
    if(fresh.length && !(await StoryUI.approve(p,fresh)).length)return false;
    if(!await pointerPreview.prepare(p))return false;
    apply(target=>Object.assign(target,p));
    return true;
  }
  async function prepareRows(rows) {
    if(project.pointer?.version!==2)return {};
    const p={media:project.media,clips:rows.flatMap(r=>r.saved),pointer:clone(project.pointer)};
    return await pointerPreview.prepare(p)?{pointer:p.pointer}:null;
  }
  async function insert(id, index, fromLibrary=false) {
    const row=find(project,id);
    let prepared={};
    if(N.clips(project,row).length) {
      if(fromLibrary && !await StoryUI.confirmExisting(row,true)) return;
    }else {
      if(!(await StoryUI.approve(project,[row],true)).length)return;
      prepared=await prepareRows([row]);
      if(!prepared)return;
    }
    ordered((p, a) => {
      Object.assign(p,prepared);
      const r = find(p, id),
        i = a.indexOf(r);
      if (i < 0) N.restore(p, r);
      else a.splice(i, 1);
      a.splice(index ?? a.length, 0, r);
    });
  }
  function take(id, exclude = false) {
    ordered((p, a) => {
      const r = find(p, id);
      N.capture(p, r);
      r.position = a.indexOf(r);
      r.excluded = exclude;
      p.clips = p.clips.filter((c) => c.story !== id);
      a.splice(a.indexOf(r), 1);
    });
  }
  function jump(t) {
    pause();
    seek(t);
    revealHead();
  }
  function toggle(id) {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
    selection.clear();
    renderTimeline();
    properties();
  }
  function blocks() {
    const out = T.groups(project.clips.filter((c) => !collapsed.has(c.story)));
    for (const r of project.news || [])
      if (collapsed.has(r.id)) {
        const members = N.clips(project, r);
        if (!members.length) continue;
        const { start, d } = N.span(members);
        out.push({
          key: r.id,
          compact: true,
          newsTitle: r.title,
          start,
          end: start + d,
          track: Math.min(...members.map((c) => c.track)),
          members,
        });
      }
    return out;
  }
  function prepare(data, only) {
    const p = data.project,
      old = new Set(project.news?.map((r) => r.id)),
      fresh = p.news.filter((r) => !old.has(r.id)),
      added = new Set(fresh.map((r) => r.id));
    if (only) {
      p.clips = p.clips.filter((c) => !added.has(c.story));
      p.markers = p.markers.filter((m) => !added.has(m.story));
      for (const k of ["trackCount", "trackHeights", "trackMuted"])
        p[k] = clone(project[k]);
      data.start = time;
    } else {
      for (const r of fresh) if (p.show?.titles) N.title(p, r);
      if (p.show) {
        N.schedule(p);
        data.start = N.span(N.clips(p, fresh[0])).start;
      }
    }
    if (!T.canPlace([], p.clips))
      throw Error("Importazione annullata per sovrapposizione");
    T.validate(p);
  }
  function moving(chosen) {
    const ids = new Set(
      chosen
        .filter((c) => !c.freeNews)
        .map((c) => c.story)
        .filter(Boolean),
    );
    return project.clips.filter(
      (c) => chosen.includes(c) || (!c.freeNews && ids.has(c.story)),
    );
  }
  function reorderAt(id, t) {
    const a = N.rows(project),
      i = a.findIndex((r) => {
        const s = N.span(N.clips(project, r));
        return t >= s.start && t < s.start + s.d;
      });
    if (i < 0 || a[i].id === id) return false;
    safe(() => insert(id, i))();
    return true;
  }
  window.NewsUI = {
    resetView,
    blocks,
    moving,
    prepare,
    toggle,
    reorderAt,
    take,
    insert,
  };
  const mime = "application/akhbar-news";
  function drop(node, where) {
    for (const type of ["dragover", "drop"])
      node.addEventListener(
        type,
        (e) => {
          if (!e.dataTransfer.types.includes(mime)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (type === "drop")
            safe(() => insert(e.dataTransfer.getData(mime), where(e), mode==="library"))();
        },
        true,
      );
  }
  drop($("timelineScroll"), (e) => {
    const t = (e.clientX - $("ruler").getBoundingClientRect().left) / scale;
    const i = N.rows(project).findIndex((r) => {
      const s = N.span(N.clips(project, r));
      return t < s.start + s.d;
    });
    return i < 0 ? undefined : i;
  });
  function preview(r) {
    const live = N.clips(project,r);
    if (r.fromTimeline && live.length) {
      const {start,d} = N.span(live);
      jump(start);
      return play(start+d);
    }
    const cs = r.saved,
      source = cs.find((c) => !c.newsOverlay && mediaOf(c)?.kind === "image"),
      d = el("dialog", "newsDialog"),
      img = el("img"),
      audio = el(cs.some(c => mediaOf(c)?.kind === "video") ? "video" : "audio");
    audio.controls = true;
    const voice = cs.find(c => c.voiceNews && mediaOf(c)?.kind === "video") ||
      cs.find(c => c.voiceNews);
    if (voice && mediaOf(voice)) {
      audio.src = mediaOf(voice).url;
      audio.onloadedmetadata = () => {
        audio.currentTime = voice.in;
        audio.playbackRate = Math.min(16, Math.max(0.25, voice.speed || 1));
      };
    } else audio.hidden = true;
    const show = () => {
      const at = voice
        ? voice.start + (audio.currentTime - voice.in) / (voice.speed || 1)
        : 0;
      if (voice && audio.currentTime >= voice.out) audio.pause();
      const c =
        cs.find(
          (c) =>
            !c.newsOverlay &&
            mediaOf(c)?.kind === "image" &&
            at >= c.start &&
            at < c.start + T.duration(c),
        ) || source;
      if (c && img.src !== mediaOf(c).url) img.src = mediaOf(c).url;
    };

    const stage = el("div", "zipStage");
    stage.append(img);
    stage.hidden = !source && !cs.some(c => c.newsOverlay);
    const layers = cs
      .filter((c) => c.newsOverlay)
      .map((c) => {
        const layer = el("img");
        layer.src = mediaOf(c).url;
        stage.append(layer);
        return [layer, c];
      });
    audio.ontimeupdate = () => {
      show();
      const at = voice
        ? voice.start + (audio.currentTime - voice.in) / (voice.speed || 1)
        : 0;
      for (const [layer, c] of layers)
        layer.hidden = at < c.start || at >= c.start + T.duration(c);
    };
    audio.ontimeupdate();
    d.append(
      el("h2", "", r.title),
      stage,
      audio,
      btn("Chiudi", () => d.close()),
    );
    d.onclose = () => {
      audio.pause();
      d.remove();
    };
    document.body.append(d);
    d.showModal();
  }
  function paint() {
    if (pane.hidden) return;
    if (tools.children[1])
      tools.children[1].textContent = project.clips.some((c) => c.originalMix)
        ? "Ascolta originale"
        : "Uniforma voce";
    const a = N.rows(project),
      all = project.news || [],
      dur = (r) =>
        N.span(N.clips(project, r).length ? N.clips(project, r) : r.saved).d;
    stats.textContent =
      all.length +
      " notizie · " +
      a.length +
      " in scaletta · " +
      N.clock(T.total(project.clips)) +
      "";
    const lib = mode === "library";
    orderBy.hidden = !lib;
    library.classList.toggle("primary", lib);
    line.classList.toggle("primary", !lib);
    actions.replaceChildren();
    if (lib)
      actions.append(
        btn("Aggiungi tutte", async () => {
          const candidates=(project.news||[]).filter(r=>!a.includes(r)&&!r.excluded);
          if(!candidates.length) return toast("Nessuna nuova notizia da aggiungere.");
          const accepted=await StoryUI.approve(project,candidates,true);
          if(!accepted.length)return;
          const prepared=await prepareRows(accepted);
          if(!prepared)return;
          ordered((p,order)=>{
            Object.assign(p,prepared);
            for(const row of accepted){
              const r=find(p,row.id);
              N.restore(p,r);
              order.push(r);
            }
          });
        }),
      );
    else
      actions.append(
        btn("Inserisci stacchetti automatici", insertBreaks),
        btn("Compatta", () => {
          for (const r of a) collapsed.add(r.id);
          renderTimeline();
        }),
        btn("Espandi", () => {
          collapsed.clear();
          renderTimeline();
        }),
        btn("Riallinea", () => ordered(() => {})),
      );
    const scroll = list.scrollTop;

    list.replaceChildren();
    const visible = lib
      ? [...all].sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title)
            : sort === "duration"
              ? dur(b) - dur(a)
              : a.created - b.created,
        )
      : [...a, ...all.filter((r) => r.excluded && !a.includes(r))];
    for (const r of visible) {
      if (!r.title.toLowerCase().includes(search.value.toLowerCase())) continue;
      const i = a.indexOf(r),
        live = i >= 0,
        cs = live ? N.clips(project, r) : r.saved,
        pics = cs.filter((c) => !c.newsOverlay && mediaOf(c)?.kind === "image"),
        start = N.span(cs).start;
      const card = el("article", "zipCard"),
        head = el("button", "newsHead"),
        img = el("img"),
        b = el("b", "", (live ? i + 1 + " · " : "") + r.title);
      card.dataset.story = r.id;
      b.dir = "auto";
      img.loading = "lazy";
      const menu = el("div"),
        options = el("button", "newsMore", "⋯");
      popup(options, menu, "Opzioni · " + r.title);
      head.title = (live ? "Vai a " : "Anteprima · ") + r.title;
      head.onclick = safe(() => (live ? jump(start) : preview(r)));
      card.classList.toggle("inUse", live);
      card.append(head, options, menu);
      BestUI.flags(card,r.id);
      if (r.locked) b.prepend("🔒 ");
      if (r.excluded) b.prepend("⏸ ");
      menu.append(el("b", "", r.title));
      if (pics.length) img.src = mediaOf(pics[0]).url;
      const video = cs.find(c => mediaOf(c)?.kind === "video");
      if (!pics.length && video) thumbnail(mediaOf(video),video.in,img);
      if (!pics.length && !video) head.append(el("span","","♫"));
      else head.append(img);
      head.append(b);
      menu.append(
        el(
          "p",
          "hint",
          N.clock(dur(r)) +
            " · " +
            pics.length +
            " foto · " + (video ? "Video · " : "") +
            (live
              ? "▶ " + N.clock(start)
              : r.excluded
                ? "Esclusa"
                : "Disponibile"),
        ),
      );
      if (
        all.some(
          (o) => o !== r && o.title.toLowerCase() === r.title.toLowerCase(),
        )
      )
        menu.append(el("small", "", "Possibile duplicato"));
      card.draggable = true;
      card.ondragstart = (e) => e.dataTransfer.setData(mime, r.id);
      if (live) {
        drop(card, () => i);
      }
      const bar = el("div", "newsActions");
      menu.append(bar);
      if (lib)
        bar.append(btn("▶ Anteprima", () => preview(r), "Anteprima sorgente"));
      if (!live)
        bar.append(
          btn(r.excluded ? "Ripristina" : "＋ Aggiungi", () =>
            insert(r.id, r.position),
          ),
        );
      if (live) {
        bar.append(
          btn("Vai", () => jump(start)),
          btn(
            "Togli dalla timeline",
            () => take(r.id),
            "Togli dalla timeline e conserva il montaggio",
          ),
        );
        if (!lib) {
          bar.append(
            btn(
              r.locked ? "Sblocca posizione" : "Blocca posizione",
              () =>
                apply((p) => {
                  find(p, r.id).locked = !r.locked;
                }),
              "Blocca posizione",
            ),
            btn("Escludi", () => take(r.id, true)),
            btn(collapsed.has(r.id) ? "Espandi" : "Compatta", () =>
              toggle(r.id),
            ),
          );
          if (i > 0) bar.append(btn("↑ Sposta su", () => insert(r.id, i - 1)));
          if (i < a.length - 1)
            bar.append(btn("↓ Sposta giù", () => insert(r.id, i + 1)));
        }
        const edit = el("details");

        edit.append(el("summary", "", "Modifica notizia"));
        const linked = cs.some((c) => !c.freeNews);
        edit.append(
          btn(linked ? "🔗 Scollega tutto" : "🔗 Ricollega", () =>
            apply((p) => {
              for (const c of N.clips(p, r)) c.freeNews = linked;
            }),
          ),
          btn("Collega selezione", () => {
            const ids = selected().map((c) => c.id);
            if (!ids.length)
              throw Error("Seleziona una foto o una clip nella timeline");
            apply((p) => {
              for (const c of p.clips.filter((c) => ids.includes(c.id))) {
                if (c.broadcast || (c.story && c.story !== r.id))
                  throw Error("Clip già assegnata");
                c.story = r.id;
                c.freeNews = false;
              }
            });
          }),
          ...(cs.some((c) => c.newsOverlay || c.newsTitle)
            ? []
            : [
                btn("＋ Titolo modificabile", () =>
                  apply((p) => N.title(p, r)),
                ),
              ]),
        );
        edit.append(
          select(
            [
              ["", "Adatta foto…"],
              ["even", "Durate uguali"],
              ["ratio", "Proporzionali"],
              ["keep", "Mantieni gli inizi"],
              ["last", "Riempi fino a fine audio"],
              ["manual", "Manuale"],
            ],
            r.fit,
            (v) =>
              ordered((p, a) => {
                if (!v) return;
                find(p, r.id).fit = v;
                N.fit(p, r, v);
              }),
          ),
        );
        if (i < a.length - 1)
          edit.append(
            select(
              [
                ["", "Separatore automatico"],
                ["normal", "Normale"],
                ["long", "Lungo"],
                ...(project.show?.extra ? [["extra", "Terzo"]] : []),
                ["none", "Nessuno"],
              ],
              r.after,
              (v) =>
                ordered((p) => {
                  if (v && v !== "none" && !p.show?.[v])
                    throw Error("Configura prima lo stacchetto");
                  delete find(p, r.id).breakLength;
                  find(p, r.id).after = v;
                }),
            ),
          );
        edit.open = true;
        menu.append(edit);
      }
      if (lib)
        bar.append(
          btn(
            "Elimina dalla raccolta",
            async () => {
              if (live) throw Error("Prima togli la notizia dalla timeline");
              if (
                (await showAppDialog({
                  message: "Eliminare dalla raccolta? " + r.title,
                  buttons: ["Elimina", "Annulla"],
                })) !== 0
              )
                return;
              apply((p) => {
                p.news = p.news.filter((o) => o.id !== r.id);
                const ids = new Set(r.saved.map((c) => c.mediaId));
                p.media = p.media.filter(
                  (m) =>
                    !m.zipAsset ||
                    !ids.has(m.id) ||
                    p.clips.some((c) => c.mediaId === m.id) ||
                    p.news.some((o) => o.saved.some((c) => c.mediaId === m.id)),
                );
              });
            },
            "Elimina dalla raccolta",
          ),
        );
      card.oncontextmenu = (e) => {
        e.preventDefault();
        options.click();
      };
      list.append(card);
    }
    list.scrollTop = scroll;
    if (!list.children.length)
      list.append(
        el(
          "p",
          "hint",
          lib
            ? "Importa i pacchetti ZIP e trascinali sulla timeline."
            : "Aggiungi una notizia dalla raccolta.",
        ),
      );
  }
  const renderBefore = renderTimeline;
  let refresh;
  renderTimeline = function () {
    document
      .querySelectorAll(".newsEmpty")
      .forEach((n) => n.classList.remove("newsEmpty"));
    renderBefore();
    if (collapsed.size) {
      for (let i = 0; i < T.trackCount(project); i++) {
        const row = $("track" + i),
          label = document.querySelector(`[data-choose-track="${i}"]`);
        if (
          row &&
          label &&
          !row.querySelector(".clip") &&
          project.clips.some((c) => c.track === i && collapsed.has(c.story))
        ) {
          row.style.height = label.style.height = "0px";
          row.classList.add("newsEmpty");
          label.classList.add("newsEmpty");
        }
      }
    }
    if (collapsed.size) alignTimelineBase();
    if (!pane.hidden) {
      clearTimeout(refresh);
      refresh = setTimeout(() => {
        if (
          !pane.querySelector(":popover-open") &&
          !list.matches(":has(:active)")
        )
          paint();
      }, 130);
    }
  };
  function dialog(name) {
    const d = el("dialog", "newsDialog");
    d.append(
      el("h2", "", name),
      btn("Chiudi", () => d.close()),
    );
    document.body.append(d);
    d.onclose = () => d.remove();
    d.showModal();
    return d;
  }
  const roles = { long: "Stacchetto lungo", normal: "Stacchetto normale" };
  const remembered = key => localStorage.getItem("akhbar-stinger-" + key) || "";
  async function applyBreaks(values) {
    const snapshot = project;
    const loaded = {};
    for (const key of Object.keys(roles)) {
      if (!values[key]) throw Error("Scegli entrambi gli stacchetti in Transizioni.");
      if (values[key] !== "keep") loaded[key] = await studio.loadStinger(values[key]);
    }
    if (snapshot !== project) throw Error("Progetto cambiato. Riprova.");
    ordered((p, a) => {
      p.show ??= {};
      for (const [key, preset] of Object.entries(loaded)) N.assign(p, key, preset);
      for (const key of ["intro", "outro", "extra"]) delete p.show[key];
      Object.assign(p.show, { close: true, simple: true });
      for (const r of a) {
        delete r.after;
        delete r.breakLength;
      }
    });
    for (const key of Object.keys(loaded))
      localStorage.setItem("akhbar-stinger-" + key, values[key]);
  }
  async function insertBreaks() {
    if (!N.rows(project).length) throw Error("Metti i titoli e le notizie nella scaletta.");
    const values = {};
    for (const key of Object.keys(roles)) {
      values[key] = project.show?.[key] ? "keep" : remembered(key);
      if (!values[key]) return configure();
    }
    try { await applyBreaks(values); }
    catch (err) { toast(err.message); return configure(); }
  }
  async function configure() {
    const presets = (await studio.stingers()).filter(o => !o.error);
    const d = dialog("Regia automatica"), values = {};
    d.append(el("p", "hint", "Metti i titoli al primo posto. Dopo i titoli viene il lungo, poi normale e lungo a turno. Chiusura sempre normale."));
    for (const [key, label] of Object.entries(roles)) {
      const current = project.show?.[key];
      const saved = remembered(key);
      values[key] = current ? "keep" : presets.some(o => o.id === saved) ? saved : "";
      const row = el("label", "", label);
      row.append(select([
        ["", "Scegli da Transizioni"],
        ...(current ? [["keep", current.name]] : []),
        ...presets.map(o => [o.id, o.name]),
      ], values[key], v => values[key] = v));
      d.append(row);
    }
    const status = el("p", "hint", "Applica ricrea gli stacchetti automatici e ripristina le durate originali.");
    d.append(status, btn("Applica alla scaletta", async e => {
      e.target.disabled = true;
      try { await applyBreaks(values); d.close(); }
      catch (err) { status.textContent = err.message; }
      finally { e.target.disabled = false; }
    }));
  }
  function measure(c) {
    return studio.newsProbe(mediaOf(c).path, c.in, c.out - c.in);
  }
  async function normalize() {
    const voices = project.clips.filter((c) => c.voiceNews);
    if (!voices.length) throw Error("Aggiungi le notizie alla timeline");
    if (voices.some((c) => c.originalMix)) {
      apply((p) => {
        for (const c of p.clips)
          if (c.originalMix) {
            Object.assign(c, c.originalMix);
            delete c.originalMix;
          }
      });
      return;
    }
    const before = JSON.stringify(project),
      gains = new Map();
    for (const [i, c] of voices.entries()) {
      toast("Analisi voce " + (i + 1) + " / " + voices.length);
      const { lufs, peak } = await measure(c);
      if (Number.isFinite(lufs) && Number.isFinite(peak) && lufs > -69)
        gains.set(
          c.id,
          Math.min(2, 10 ** (Math.min(-16 - lufs, -1 - peak) / 20)),
        );
    }
    if (JSON.stringify(project) !== before)
      throw Error("Progetto modificato. Ripeti l’analisi.");
    if (!gains.size) throw Error("Nessuna voce misurabile");
    apply((p) => {
      for (const c of p.clips)
        if (gains.has(c.id)) {
          c.originalMix = {
            volume: c.volume,
            volumePoints: c.volumePoints || [],
          };
          const gain = gains.get(c.id);
          if (c.volumePoints?.length) {
            const max = Math.max(...c.volumePoints.map((pt) => pt.value));
            if (max)
              c.volumePoints = c.volumePoints.map((pt) => ({
                ...pt,
                value: (gain * pt.value) / max,
              }));
          }
          c.volume = gain;
        }
    });
    toast("Voce regolata · obiettivo −16 LUFS · picco massimo stimato −1 dBTP");
  }
  async function inspect() {
    const d = dialog("Controlla progetto"),
      status = el("p", "hint", "Analisi dei file e dei livelli…");
    d.append(status);
    let n = 0;
    function report(t, label) {
      n++;
      d.append(
        btn(N.clock(t) + " · " + label, () => {
          d.close();
          jump(t);
        }),
      );
    }
    for (const issue of N.check(project)) report(...issue);
    const snapshot = JSON.stringify(project);
    for (const m of project.media.filter((m) => m.path)) {
      if (!d.open) return;
      const first = project.clips.find((c) => c.mediaId === m.id);
      try {
        await studio.newsProbe(m.path);
      } catch {
        report(first?.start || 0, "File mancante · " + m.name);
      }
    }
    for (const c of project.clips.filter(
      (c) => mediaOf(c).hasAudio && !c.muted && !project.trackMuted?.[c.track],
    )) {
      if (!d.open) return;
      try {
        const { peak } = await measure(c),
          gain = c.volumePoints?.length
            ? Math.max(...c.volumePoints.map((x) => x.value))
            : c.volume;
        if (peak + 20 * Math.log10(gain) > -0.99)
          report(c.start, "Picco elevato · " + mediaOf(c).name);
      } catch {
        report(c.start, "Audio non analizzabile");
      }
    }
    status.textContent =
      snapshot !== JSON.stringify(project)
        ? "Progetto cambiato. Ripeti il controllo."
        : n
          ? n + " avvisi · fai clic per raggiungerli"
          : "Nessun problema rilevato";
  }
  tools.append(
    btn("⚙ Regia automatica", configure),
    btn("Uniforma voce", normalize),
    btn("Controlla progetto", inspect),
    btn("Copia capitoli YouTube", async () => {
      const s = N.chapters(project);
      if (!s) throw Error("Scaletta vuota");
      try {
        await navigator.clipboard.writeText(s);
        toast("Capitoli copiati");
      } catch {
        const d = dialog("Capitoli YouTube"),
          a = el("textarea");
        a.value = s;
        d.append(a);
        a.select();
      }
    }),
  );
  tools.classList.add("newsTools");
  const link = btn(
    "🔗",
    () => {
      const cs = selected().filter((c) => c.story);
      if (!cs.length) throw Error("Seleziona una clip di una notizia");
      apply((p) => {
        for (const c of p.clips)
          if (cs.some((x) => x.id === c.id)) c.freeNews = !c.freeNews;
      });
    },
    "Collega o scollega la clip dalla notizia",
  );
  $("linkTool").after(link);
  const check = btn("Controlla progetto", () => {
    $("exportDialog").close();
    inspect();
  });
  $("exportAdvanced").before(check);
})();
