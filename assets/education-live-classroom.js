/* IDEA LAB — supervised LiveKit classroom UI */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let room = null;
  let activeSessionId = null;
  let activeRequestId = null;
  let activeRole = null;
  let livekit = null;
  let joining = false;
  let joinGeneration = 0;
  let lastSessionId = null;
  let lastRequestId = null;
  let sessionStatusPoll = null;
  let endingSession = false;

  function ensureDialog() {
    if ($("ideaClassroomDialog")) return;
    const style = document.createElement("style");
    style.textContent = `
      #ideaClassroomDialog{width:min(1120px,96vw);max-width:1120px;height:min(92vh,860px);max-height:92vh;padding:0;border:1px solid rgba(150,103,255,.4);border-radius:20px;background:#090e1d;color:#f5f6ff;overflow:hidden}
      #ideaClassroomDialog::backdrop{background:rgba(0,0,0,.82);backdrop-filter:blur(8px)}
      .ic-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.1);background:#11182b}
      .ic-head h2{font-size:16px;margin:0}.ic-head p{font-size:11px;color:#a5abc2;margin:3px 0 0}
      .ic-layout{display:grid;grid-template-columns:minmax(0,1fr) 250px;height:calc(100% - 64px);min-height:0}
      .ic-stage{display:flex;flex-direction:column;min-width:0;min-height:0;padding:14px;gap:12px}
      .ic-videos{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;align-content:start;overflow:auto;flex:1}
      .ic-tile{position:relative;aspect-ratio:16/9;min-height:150px;border:1px solid rgba(255,255,255,.1);border-radius:13px;background:linear-gradient(145deg,#171d35,#080d19);overflow:hidden;display:grid;place-items:center}
      .ic-tile video{width:100%;height:100%;object-fit:contain;background:#050812}.ic-tile .ic-name{position:absolute;left:9px;bottom:8px;padding:5px 8px;border-radius:8px;background:rgba(0,0,0,.65);font-size:11px}
      .ic-avatar{font-size:28px;color:#c9b7ff}.ic-controls{display:flex;justify-content:center;gap:8px;flex-wrap:wrap}
      .ic-controls button,.ic-close{border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:10px 13px;background:#1a2340;color:#fff;font-size:12px;font-weight:800}
      .ic-controls button[aria-pressed=true]{background:#4b337e;border-color:#a17aff}.ic-controls button:disabled{opacity:.45;cursor:not-allowed}
      .ic-side{padding:16px;border-left:1px solid rgba(255,255,255,.1);background:#10172a;overflow:auto}.ic-side h3{font-size:13px;margin:0 0 12px}
      .ic-participant{font-size:12px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.08);color:#d8dced}
      .ic-status{font-size:12px;color:#b8c8dc;min-height:18px;text-align:center}.ic-error{color:#ffb3b3}
      .ic-audio{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
      @media(max-width:700px){#ideaClassroomDialog{width:100vw;height:100dvh;max-height:100dvh;border-radius:0}.ic-layout{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) 145px}.ic-side{border-left:0;border-top:1px solid rgba(255,255,255,.1);padding:10px 14px}.ic-side h3{margin-bottom:5px}.ic-participant{display:inline-block;margin-right:10px;border:0}.ic-videos{grid-template-columns:1fr 1fr}.ic-tile{min-height:100px}.ic-controls button{padding:9px 10px}}
    `;
    document.head.append(style);
    const dialog = document.createElement("dialog");
    dialog.id = "ideaClassroomDialog";
    dialog.innerHTML = `
      <header class="ic-head"><div><h2 id="icTitle">Jonli sinfxona</h2><p id="icSubtitle">Xavfsiz ulanish tayyorlanmoqda…</p></div><button class="ic-close" id="icClose" type="button">Chiqish</button></header>
      <div class="ic-layout"><section class="ic-stage"><div class="ic-videos" id="icVideos"><div class="ic-tile"><span class="ic-avatar">◎</span><span class="ic-name">Ulanish kutilmoqda</span></div></div>
      <div class="ic-status" id="icStatus" role="status" aria-live="polite"></div><div class="ic-controls" id="icControls">
        <button id="icMic" type="button" aria-pressed="false" hidden>Mikrofon</button><button id="icCamera" type="button" aria-pressed="false" hidden>Kamera</button><button id="icShare" type="button" aria-pressed="false" hidden>Ekranni ulashish</button><button id="icReconnect" type="button" hidden>Qayta ulanish</button><button id="icEnd" type="button" hidden>Darsni yakunlash</button>
      </div></section><aside class="ic-side"><h3>Ishtirokchilar</h3><div id="icParticipants"></div><p style="font-size:10px;color:#8f9ab5;margin-top:14px">Dars davomida ustoz ko‘rsatmalariga amal qiling. Ushbu xona yozib olinmaydi.</p></aside></div>`;
    document.body.append(dialog);
    $("icClose").addEventListener("click", closeRoom);
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); closeRoom(); });
    $("icMic").addEventListener("click", () => toggleTrack("mic"));
    $("icCamera").addEventListener("click", () => toggleTrack("camera"));
    $("icShare").addEventListener("click", () => toggleTrack("share"));
    $("icReconnect").addEventListener("click", () => {
      if (lastSessionId && lastRequestId) openRoom(lastSessionId, lastRequestId);
    });
    $("icEnd").addEventListener("click", endSession);
  }

  function status(text, error = false) {
    const el = $("icStatus");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("ic-error", error);
  }

  function participantLabel(participant) {
    return participant?.isLocal ? (activeRole === "teacher" ? "Siz — o‘qituvchi" : "Siz — o‘quvchi") : "Dars ishtirokchisi";
  }

  function refreshParticipants() {
    if (!room || !$("icParticipants")) return;
    const entries = [room.localParticipant, ...room.remoteParticipants.values()];
    $("icParticipants").replaceChildren(...entries.map((participant) => {
      const item = document.createElement("div");
      item.className = "ic-participant";
      item.textContent = "● " + participantLabel(participant);
      return item;
    }));
  }

  function tileFor(key, label) {
    let tile = document.querySelector('[data-ic-tile="' + key + '"]');
    if (tile) return tile;
    tile = document.createElement("div");
    tile.className = "ic-tile";
    tile.dataset.icTile = key;
    const avatar = document.createElement("span");
    avatar.className = "ic-avatar";
    avatar.textContent = "◎";
    const name = document.createElement("span");
    name.className = "ic-name";
    name.textContent = label;
    tile.append(avatar, name);
    $("icVideos").append(tile);
    return tile;
  }

  function attachTrack(track, participant, publication) {
    if (track.kind === "audio") {
      const audio = track.attach();
      audio.className = "ic-audio";
      audio.dataset.icParticipantSid = participant.sid || "";
      audio.dataset.icTrackSid = track.sid || publication?.trackSid || "";
      $("icVideos").append(audio);
      return;
    }
    const key = (participant.isLocal ? "local" : participant.sid) + "-" + (track.sid || publication?.trackSid || "video");
    const tile = tileFor(key, participantLabel(participant));
    const video = track.attach();
    video.autoplay = true;
    video.playsInline = true;
    if (participant.isLocal) video.muted = true;
    const old = tile.querySelector("video");
    if (old) old.remove();
    tile.insertBefore(video, tile.querySelector(".ic-name"));
    const avatar = tile.querySelector(".ic-avatar");
    if (avatar) avatar.hidden = true;
  }

  function removeParticipant(participant) {
    document.querySelectorAll("[data-ic-tile]").forEach((tile) => {
      if (tile.dataset.icTile.startsWith(participant.sid + "-")) tile.remove();
    });
    document.querySelectorAll("[data-ic-participant-sid]").forEach((element) => {
      if (element.dataset.icParticipantSid === participant.sid) {
        element.pause?.();
        element.srcObject = null;
        element.remove();
      }
    });
    refreshParticipants();
  }

  async function toggleTrack(kind) {
    if (!room || activeRole !== "teacher") return;
    const button = kind === "mic" ? $("icMic") : kind === "camera" ? $("icCamera") : $("icShare");
    button.disabled = true;
    try {
      const participant = room.localParticipant;
      const current = button.getAttribute("aria-pressed") === "true";
      if (kind === "mic") await participant.setMicrophoneEnabled(!current);
      if (kind === "camera") await participant.setCameraEnabled(!current);
      if (kind === "share") await participant.setScreenShareEnabled(!current);
      button.setAttribute("aria-pressed", String(!current));
      button.textContent = kind === "mic" ? (!current ? "Mikrofonni o‘chirish" : "Mikrofonni yoqish")
        : kind === "camera" ? (!current ? "Kamerani o‘chirish" : "Kamerani yoqish")
        : (!current ? "Ulashishni to‘xtatish" : "Ekranni ulashish");
    } catch (error) {
      status(error?.message || "Qurilmani boshqarib bo‘lmadi.", true);
    } finally {
      button.disabled = false;
    }
  }

  function resetControls() {
    if ($("icEnd")) { $("icEnd").hidden = true; $("icEnd").disabled = false; }
    ["icMic", "icCamera", "icShare"].forEach((id) => {
      const button = $(id);
      if (!button) return;
      button.hidden = true;
      button.disabled = false;
      button.setAttribute("aria-pressed", "false");
      button.textContent = id === "icMic" ? "Mikrofon" : id === "icCamera" ? "Kamera" : "Ekranni ulashish";
    });
  }

  function clearClassroomMedia() {
    if ($("icVideos")) $("icVideos").replaceChildren();
    if ($("icParticipants")) $("icParticipants").replaceChildren();
    resetControls();
  }

  async function closeRoom() {
    joinGeneration += 1;
    if (sessionStatusPoll) window.clearInterval(sessionStatusPoll);
    sessionStatusPoll = null;
    joining = false;
    const closingRoom = room;
    room = null;
    if (activeSessionId) window.dispatchEvent(new CustomEvent("idea:classroom-disconnected", { detail: { sessionId: activeSessionId, requestId: activeRequestId } }));
    activeSessionId = null;
    activeRequestId = null;
    activeRole = null;
    lastSessionId = null;
    lastRequestId = null;
    endingSession = false;
    if ($("ideaClassroomDialog")?.open) $("ideaClassroomDialog").close();
    clearClassroomMedia();
    status("");
    if (closingRoom) {
      try { await closingRoom.disconnect(); } catch (_) {}
      try { closingRoom.removeAllListeners(); } catch (_) {}
    }
  }

  async function endSession() {
    if (!room || activeRole !== "teacher" || !activeSessionId || endingSession) return;
    if (!window.confirm("Darsni yakunlaysizmi? O‘quvchilar uchun jonli sinfxona va chat yopiladi.")) return;
    const sessionId = activeSessionId;
    const button = $("icEnd");
    endingSession = true;
    if (button) button.disabled = true;
    status("Dars yakunlanmoqda…");
    try {
      const client = window.IDEALAB_AUTH?.getClient?.();
      if (!client) throw new Error("Akkaunt xizmati ulanmagan.");
      const result = await client.rpc("idea_lab_finish_my_education_live_session", {
        p_session_id: sessionId
      });
      if (result.error || !result.data?.live_ended_at) {
        throw result.error || new Error("Dars holati yangilanmadi.");
      }
      window.dispatchEvent(new CustomEvent("idea:classroom-ended", {
        detail: { sessionId, requestId: activeRequestId }
      }));
      await closeRoom();
    } catch (error) {
      endingSession = false;
      if (button) button.disabled = false;
      status(error?.message || "Darsni yakunlab bo‘lmadi. Qayta urinib ko‘ring.", true);
    }
  }

  async function checkSessionStatus(sessionId, attempt) {
    if (attempt !== joinGeneration || !activeSessionId || activeSessionId !== sessionId) return;
    const client = window.IDEALAB_AUTH?.getClient?.();
    if (!client) return;
    try {
      const result = await client.rpc("idea_lab_get_my_education_live_session", {
        p_session_id: sessionId
      });
      if (attempt !== joinGeneration || activeSessionId !== sessionId) return;
      if (!result.error && result.data &&
          (result.data.live_ended_at || result.data.status !== "scheduled")) {
        window.dispatchEvent(new CustomEvent("idea:classroom-ended", {
          detail: { sessionId, requestId: activeRequestId }
        }));
        status("O‘qituvchi darsni yakunladi.");
        await closeRoom();
      }
    } catch (_) {}
  }
  async function openRoom(sessionId, requestId) {
    if (joining) return;
    if (typeof sessionId !== "string" || !/^[0-9a-f-]{36}$/i.test(sessionId) ||
        typeof requestId !== "string" || !/^[0-9a-f-]{36}$/i.test(requestId)) {
      window.alert("Dars identifikatori noto‘g‘ri.");
      return;
    }
    joining = true;
    endingSession = false;
    if (sessionStatusPoll) window.clearInterval(sessionStatusPoll);
    sessionStatusPoll = null;
    lastSessionId = sessionId;
    lastRequestId = requestId;
    if ($("icReconnect")) $("icReconnect").hidden = true;
    const attempt = ++joinGeneration;
    // End the previous chat lifecycle before switching sessions, including when
    // the next room fails to connect. This prevents stale chat polling/UI.
    if (activeSessionId) {
      window.dispatchEvent(new CustomEvent("idea:classroom-disconnected", {
        detail: { sessionId: activeSessionId, requestId: activeRequestId }
      }));
    }
    activeSessionId = null;
    activeRole = null;
    const previousRoom = room;
    room = null;
    if (previousRoom) {
      try { await previousRoom.disconnect(); } catch (_) {}
      try { previousRoom.removeAllListeners(); } catch (_) {}
    }
    if (attempt !== joinGeneration) return;
    ensureDialog();
    activeSessionId = sessionId;
    activeRequestId = requestId;
    activeRole = null;
    clearClassroomMedia();
    $("icTitle").textContent = "Jonli sinfxona";
    $("icSubtitle").textContent = "Server ruxsati tekshirilmoqda…";
    status("Xavfsiz kirish ruxsati olinmoqda…");
    $("ideaClassroomDialog").showModal();

    let attemptRoom = null;
    try {
      const auth = window.IDEALAB_AUTH;
      const client = auth && auth.getClient();
      if (!client) throw new Error("Akkaunt xizmati ulanmagan. Qayta kiring.");
      const sessionResult = await auth.getSession();
      if (attempt !== joinGeneration) return;
      if (!sessionResult.ok || !sessionResult.data?.session?.access_token) {
        throw new Error("Sessiya topilmadi. Qayta kiring.");
      }
      const response = await client.functions.invoke("education-livekit-token", {
        body: { sessionId }
      });
      if (attempt !== joinGeneration) return;
      if (response.error) throw response.error;
      const data = response.data;
      if (!data?.url || !data?.token) throw new Error(data?.error || "Jonli sinfxona hozircha sozlanmagan.");
      if (data.role !== "teacher" && data.role !== "student") {
        throw new Error("Server darsdagi rolingizni tasdiqlamadi.");
      }
      // The server response is authoritative; caller-supplied UI role is never trusted.
      activeRole = data.role;
      $("icSubtitle").textContent = activeRole === "teacher"
        ? "O‘qituvchi rejimi"
        : "O‘quvchi rejimi · faqat tomosha qilish";
      if (!livekit) livekit = await import("https://esm.sh/livekit-client@2.15.6");
      if (attempt !== joinGeneration) return;
      const { Room, RoomEvent, Track } = livekit;
      attemptRoom = new Room({ adaptiveStream: true, dynacast: true, stopLocalTrackOnUnpublish: true });
      room = attemptRoom;
      attemptRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (room === attemptRoom && attempt === joinGeneration) attachTrack(track, participant, publication);
      });
      attemptRoom.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
        track.detach().forEach((element) => element.remove());
        if (room === attemptRoom && track.kind === "video") {
          const key = (participant.isLocal ? "local" : participant.sid) + "-" + (track.sid || publication?.trackSid || "video");
          const tile = document.querySelector('[data-ic-tile="' + key + '"]');
          if (tile) tile.remove();
        }
      });
      attemptRoom.on(RoomEvent.ParticipantConnected, (participant) => {
        if (room !== attemptRoom || attempt !== joinGeneration) return;
        refreshParticipants();
        if (activeRole === "student" && participant?.name === "O‘qituvchi") {
          status("O‘qituvchi qayta ulandi. Dars davom etmoqda.");
        }
      });
      attemptRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
        if (room !== attemptRoom || attempt !== joinGeneration) return;
        removeParticipant(participant);
        if (activeRole === "student" && participant?.name === "O‘qituvchi") {
          status("O‘qituvchi sinfxonadan chiqdi. Dars holati aniqlashtirilmoqda.");
        }
      });
      attemptRoom.on(RoomEvent.LocalTrackPublished, (publication, participant) => {
        const track = publication.track;
        if (track && room === attemptRoom) attachTrack(track, participant, publication);
      });
      attemptRoom.on(RoomEvent.LocalTrackUnpublished, (publication, participant) => {
        if (publication.track) publication.track.detach().forEach((element) => element.remove());
        if (room === attemptRoom && participant?.isLocal && publication.kind === Track.Kind.Video) {
          const key = "local-" + (publication.trackSid || "video");
          const tile = document.querySelector('[data-ic-tile="' + key + '"]');
          if (tile) tile.remove();
        }
      });
      attemptRoom.on(RoomEvent.Reconnecting, () => {
        if (room === attemptRoom && attempt === joinGeneration) status("Internet aloqasi tiklanmoqda…");
      });
      attemptRoom.on(RoomEvent.Reconnected, () => {
        if (room === attemptRoom && attempt === joinGeneration) {
          refreshParticipants();
          status("Aloqa tiklandi. Dars davom etmoqda.");
        }
      });
      attemptRoom.on(RoomEvent.Disconnected, () => {
        if (room !== attemptRoom || attempt !== joinGeneration) return;
        room = null;
        if (sessionStatusPoll) window.clearInterval(sessionStatusPoll);
        sessionStatusPoll = null;
        window.dispatchEvent(new CustomEvent("idea:classroom-disconnected", { detail: { sessionId: activeSessionId, requestId: activeRequestId } }));
        activeSessionId = null;
        activeRequestId = null;
        activeRole = null;
        clearClassroomMedia();
        if ($("icReconnect")) $("icReconnect").hidden = false;
        status("Sinfxona bilan aloqa uzildi. Darsga qayta ulanishga urinib ko‘ring.", true);
        try { attemptRoom.removeAllListeners(); } catch (_) {}
      });
      await attemptRoom.connect(data.url, data.token);
      if (attempt !== joinGeneration || room !== attemptRoom) {
        try { await attemptRoom.disconnect(); } catch (_) {}
        try { attemptRoom.removeAllListeners(); } catch (_) {}
        if (room === attemptRoom) room = null;
        return;
      }
      refreshParticipants();
      if ($("icReconnect")) $("icReconnect").hidden = true;
      window.dispatchEvent(new CustomEvent("idea:classroom-connected", { detail: { sessionId, requestId, role: activeRole } }));
      if (activeRole === "teacher") {
        $("icEnd").hidden = false;
        $("icMic").hidden = false; $("icCamera").hidden = false; $("icShare").hidden = false;
        status("Ulandingiz. Mikrofon va kamerani kerak bo‘lganda yoqing.");
      } else {
        status("Darsga ulandingiz. Siz tomosha qilish rejimidasiz.");
        sessionStatusPoll = window.setInterval(() => checkSessionStatus(sessionId, attempt), 4000);
      }
    } catch (error) {
      if (attempt === joinGeneration) {
        status(error?.message || "Sinfxonaga ulanib bo‘lmadi.", true);
        if (attemptRoom) {
          if (room === attemptRoom) room = null;
          try { await attemptRoom.disconnect(); } catch (_) {}
          try { attemptRoom.removeAllListeners(); } catch (_) {}
        }
        clearClassroomMedia();
        if ($("icReconnect")) $("icReconnect").hidden = false;
      }
    } finally {
      if (attempt === joinGeneration) joining = false;
    }
  }

  window.IDEA_EDU_CLASSROOM = Object.freeze({ open: openRoom, close: closeRoom });
})();