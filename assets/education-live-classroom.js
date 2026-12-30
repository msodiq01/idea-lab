/* IDEA LAB Education — secure LiveKit classroom for scheduled lesson requests. */
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get("sessionId");
  const joinButton = byId("joinClassroom");
  const status = byId("roomStatus");
  const videos = byId("roomVideos");
  const participants = byId("roomParticipants");
  const roleLabel = byId("roomRole");
  const micButton = byId("roomMic");
  const cameraButton = byId("roomCamera");
  const shareButton = byId("roomShare");
  const leaveButton = byId("leaveClassroom");
  const startLessonButton = byId("startLesson");
  const endLessonButton = byId("endLesson");
  let currentLessonTitle = "";
  let cohortChatTimer = null;

  let room = null;
  let livekit = null;
  let activeRole = null;
  let joining = false;
  let generation = 0;
  let lessonStarted = false;
  const studentPermissions = new Map();

  function setStatus(message, isError = false) {
    status.textContent = message || "";
    status.dataset.state = isError ? "error" : "ok";
  }

  function mountLessonChat(client, data) {
    const host = byId("liveLessonChat");
    if (!host) return;
    host.replaceChildren();
    if (cohortChatTimer) {
      window.clearInterval(cohortChatTimer);
      cohortChatTimer = null;
    }
    if (data.groupId && /^[0-9a-f-]{36}$/i.test(String(data.groupId))) {
      const card = make("section", "live-lesson-chat-card");
      const heading = make("strong", "", "Guruh suhbati");
      const messages = make("div", "live-lesson-chat-messages");
      messages.style.cssText = "display:flex;flex-direction:column;gap:8px;max-height:260px;overflow:auto;padding:10px 0";
      const form = make("form", "live-lesson-chat-composer");
      form.style.cssText = "display:flex;gap:8px;align-items:flex-end";
      const field = make("textarea", "");
      field.rows = 2;
      field.maxLength = 4000;
      field.required = true;
      field.placeholder = "Guruhga xabar yozing…";
      field.style.cssText = "flex:1;min-width:0;resize:vertical;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#101522;color:#fff;font:12px Inter";
      const send = make("button", "room-action", "Yuborish");
      send.type = "submit";
      form.append(field, send);
      card.append(heading, messages, form);
      host.append(card);

      const render = async () => {
        const result = await client.rpc("idea_lab_list_education_course_group_messages", {
          p_group_id: data.groupId, p_limit: 60
        });
        if (result.error) return;
        const atBottom = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 70;
        messages.replaceChildren();
        (Array.isArray(result.data) ? result.data : []).forEach((row) => {
          const bubble = make("div", "live-lesson-chat-message");
          const name = make("strong", "", row.sender_name || "Guruh a’zosi");
          const body = make("p", "", row.body || "Biriktirilgan fayl");
          body.style.cssText = "margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;color:#eceaf2";
          name.style.cssText = "font-size:9px;color:#c8b8ee";
          bubble.style.cssText = "padding:8px 10px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(255,255,255,.035)";
          bubble.append(name, body);
          messages.append(bubble);
        });
        if (atBottom) messages.scrollTop = messages.scrollHeight;
      };

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const value = field.value.trim();
        if (!value) return;
        send.disabled = true;
        try {
          const result = await client.rpc("idea_lab_send_education_course_group_message", {
            p_group_id: data.groupId, p_body: value
          });
          if (result.error) throw result.error;
          field.value = "";
          await render();
        } catch (error) {
          setStatus(error?.message || "Guruh xabarini yuborib bo‘lmadi.", true);
        } finally {
          send.disabled = false;
        }
      });
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          form.requestSubmit();
        }
      });
      render();
      cohortChatTimer = window.setInterval(render, 8000);
      return;
    }
    if ((data.requestId || data.bookingId) && window.IDEALAB_EDUCATION_CHAT?.attach) {
      const card = make("div", "live-lesson-chat-card");
      window.IDEALAB_EDUCATION_CHAT.attach(card, client, {
        request_id: data.requestId,
        booking_id: data.bookingId,
        status: data.bookingId ? (data.bookingStatus || "booked") : (data.requestStatus || "accepted"),
        role: activeRole
      });
      host.append(card);
      return;
    }
    host.append(make("p", "education-chat-status",
      "Bu dars hozircha yozishma so‘roviga bog‘lanmagan yoki sinov bandi topilmadi. Xabarlar xavfsizligi uchun boshqa suhbat ochilmadi."));
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function participantName(participant) {
    return participant?.isLocal
      ? (activeRole === "teacher" ? "Siz — ustoz" : "Siz — o‘quvchi")
      : (participant?.name || "Dars ishtirokchisi");
  }

  function publicationState(participant, source) {
    const publication = participant.getTrackPublication?.(source);
    if (!publication || publication.isMuted) return "O‘chiq";
    return "Yoqilgan";
  }

  function renderVideoPlaceholders(rows) {
    if (!videos) return;
    for (const participant of rows) {
      const participantKey = participant.isLocal ? "local" : participant.sid;
      if (!participantKey) continue;
      const hasVideo = Array.from(videos.querySelectorAll("[data-room-tile]"))
        .some((tile) => tile.dataset.roomTile.startsWith(participantKey + "-"));
      const placeholderSelector = '[data-room-placeholder-for="' + participantKey + '"]';
      const placeholder = videos.querySelector(placeholderSelector);
      if (hasVideo) {
        placeholder?.remove();
        continue;
      }
      if (!placeholder) {
        const tile = make("div", "room-video-tile room-video-placeholder");
        tile.dataset.roomPlaceholderFor = participantKey;
        const avatar = make("div", "room-video-avatar",
          participantName(participant).trim().slice(0, 1).toUpperCase());
        const label = make("strong", "room-video-placeholder-name", participantName(participant));
        const note = make("span", "room-video-placeholder-note", "Kamera o‘chiq · audio orqali qatnashmoqda");
        tile.append(avatar, label, note);
        videos.append(tile);
      }
    }
  }

  function renderSpeakingState(participant) {
    const participantKey = participant?.isLocal ? "local" : participant?.sid;
    if (!participantKey || !videos) return;
    const speaking = Boolean(participant.isSpeaking);
    const selector = '[data-room-tile="' + participantKey + '-"], [data-room-placeholder-for="' + participantKey + '"]';
    const tile = Array.from(videos.querySelectorAll("[data-room-tile], [data-room-placeholder-for]"))
      .find((node) => node.dataset.roomTile?.startsWith(participantKey + "-") ||
        node.dataset.roomPlaceholderFor === participantKey);
    if (!tile) return;
    tile.classList.toggle("room-speaking", speaking);
    let indicator = tile.querySelector(".room-speaking-indicator");
    if (speaking && !indicator) {
      indicator = make("span", "room-speaking-indicator", "Gapiryapti");
      tile.append(indicator);
    } else if (!speaking) {
      indicator?.remove();
    }
  }

  function renderAllSpeakingStates() {
    if (!room) return;
    const rows = [room.localParticipant, ...room.remoteParticipants.values()];
    rows.forEach(renderSpeakingState);
  }

  function permissionSnapshot(participant) {
    const permissions = participant?.permissions || {};
    const sources = Array.isArray(permissions.canPublishSources) ? permissions.canPublishSources : [];
    const allowed = (source) => sources.some((value) =>
      String(value).toLowerCase().includes(source)
    );
    return {
      microphone: Boolean(permissions.canPublish && allowed("microphone")),
      camera: Boolean(permissions.canPublish && allowed("camera"))
    };
  }

  function renderParticipants() {
    if (!room) return;
    const rows = [room.localParticipant, ...room.remoteParticipants.values()];
    rows.sort((a, b) => Number(Boolean(b.isSpeaking)) - Number(Boolean(a.isSpeaking)));
    if (byId("roomParticipantCount")) {
      byId("roomParticipantCount").textContent = rows.length + " ishtirokchi";
    }
    participants.replaceChildren(...rows.map((participant) => {
      const item = make("div", "room-participant");
      const heading = make("div", "room-participant-heading");
      const name = make("strong", "", participantName(participant));
      const live = make("span", "room-live-dot", participant.isSpeaking ? "Gapiryapti" : (participant.isLocal ? "Siz" : "Ulangan"));
      live.classList.toggle("room-speaking-text", Boolean(participant.isSpeaking));
      heading.append(name, live);
      item.append(heading);
      const state = make("div", "room-device-state",
        "Mikrofon: " + publicationState(participant, livekit.Track.Source.Microphone) +
        " · Kamera: " + publicationState(participant, livekit.Track.Source.Camera));
      item.append(state);

      if (activeRole === "teacher" && !participant.isLocal) {
        const controls = make("div", "room-student-controls");
        let current = studentPermissions.get(participant.identity);
        if (!current) {
          current = permissionSnapshot(participant);
          studentPermissions.set(participant.identity, current);
        }
        const mic = make("button", "room-permission-button",
          current.microphone ? "Mikrofon ruxsatini olish" : "Mikrofon berish");
        mic.type = "button";
        mic.addEventListener("click", () => updateStudentPermission(participant, "microphone", !current.microphone));
        const camera = make("button", "room-permission-button",
          current.camera ? "Kamera ruxsatini olish" : "Kamera berish");
        camera.type = "button";
        camera.addEventListener("click", () => updateStudentPermission(participant, "camera", !current.camera));
        controls.append(mic, camera);
        item.append(controls);
      }
      return item;
    }));
    renderVideoPlaceholders(rows);
    renderAllSpeakingStates();
  }

  async function updateStudentPermission(participant, kind, enabled) {
    if (!room || activeRole !== "teacher" || !participant?.identity) return;
    const current = studentPermissions.get(participant.identity) || { microphone: false, camera: false };
    const next = { ...current, [kind]: enabled };
    const buttons = participants.querySelectorAll(".room-permission-button");
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const auth = window.IDEALAB_AUTH;
      const client = auth?.getClient?.();
      if (!client) throw new Error("Akkaunt xizmati ulanmagan.");
      const result = await client.functions.invoke("education-livekit-permissions", {
        body: {
          sessionId,
          targetIdentity: participant.identity,
          microphone: next.microphone,
          camera: next.camera
        }
      });
      if (result?.error) {
        const message = result.data?.error || result.error.message;
        throw new Error(message || "Ruxsatni yangilab bo‘lmadi.");
      }
      studentPermissions.set(participant.identity, next);
      renderParticipants();
      setStatus(participantName(participant) + " uchun " +
        (kind === "microphone" ? "mikrofon" : "kamera") +
        (enabled ? " ruxsati berildi." : " ruxsati qaytarib olindi."));
    } catch (error) {
      setStatus(error?.message || "O‘quvchi ruxsatini o‘zgartirib bo‘lmadi.", true);
      renderParticipants();
    }
  }

  function applyLocalPermissions() {
    if (!room || activeRole !== "student") return;
    const permissions = room.localParticipant.permissions || {};
    const sources = Array.isArray(permissions.canPublishSources) ? permissions.canPublishSources : [];
    const sourceAllowed = (source) => sources.some((value) =>
      String(value).toLowerCase().includes(String(source).toLowerCase())
    );
    const micAllowed = Boolean(permissions.canPublish && (sourceAllowed("microphone") || sources.length === 0));
    const cameraAllowed = Boolean(permissions.canPublish && (sourceAllowed("camera") || sources.length === 0));
    micButton.hidden = !micAllowed;
    cameraButton.hidden = !cameraAllowed;
    shareButton.hidden = true;
    micButton.disabled = false;
    cameraButton.disabled = false;
    micButton.textContent = room.localParticipant.isMicrophoneEnabled
      ? "Mikrofonni o‘chirish" : "Mikrofonni yoqish";
    cameraButton.textContent = room.localParticipant.isCameraEnabled
      ? "Kamerani o‘chirish" : "Kamerani yoqish";
    micButton.setAttribute("aria-pressed", String(Boolean(room.localParticipant.isMicrophoneEnabled)));
    cameraButton.setAttribute("aria-pressed", String(Boolean(room.localParticipant.isCameraEnabled)));
  }

  function updatePresenceStatus() {
    if (!room) return;
    if (lessonStarted) {
      setStatus(activeRole === "teacher" ? "Dars boshlandi. O‘quvchi bilan jonli mashg‘ulot davom etmoqda." : "Dars boshlandi. O‘qituvchi bilan jonli mashg‘ulot davom etmoqda.");
      return;
    }
    const remoteCount = room.remoteParticipants.size;
    if (!remoteCount) {
      setStatus(activeRole === "teacher"
        ? "Sinfxona ochiq. O‘quvchi ulanishi kutilmoqda."
        : "Sinfxonaga ulandingiz. O‘qituvchi ulanishi kutilmoqda.");
      return;
    }
    setStatus(activeRole === "teacher"
      ? "O‘quvchi sinfxonaga qo‘shildi. Darsni boshlashingiz mumkin."
      : "O‘qituvchi sinfxonaga qo‘shildi. Dars davom etmoqda.");
  }

  function getTile(participant, track) {
    const participantKey = participant.isLocal ? "local" : participant.sid;
    const trackKey = track.sid || "video";
    const key = participantKey + "-" + trackKey;
    let tile = videos.querySelector('[data-room-tile="' + key + '"]');
    if (!tile) {
      tile = make("div", "room-video-tile");
      tile.dataset.roomTile = key;
      const label = make("span", "room-video-label", participantName(participant));
      tile.append(label);
      videos.append(tile);
    }
    videos.querySelector('[data-room-placeholder-for="' + participantKey + '"]')?.remove();
    return tile;
  }

  function attachTrack(track, participant) {
    if (track.kind === "audio") {
      const audio = track.attach();
      audio.autoplay = true;
      audio.dataset.roomParticipant = participant.sid || "local";
      videos.append(audio);
      return;
    }
    if (track.kind !== "video") return;
    const tile = getTile(participant, track);
    const video = track.attach();
    video.autoplay = true;
    video.playsInline = true;
    if (participant.isLocal) video.muted = true;
    const previous = tile.querySelector("video");
    if (previous) previous.remove();
    tile.insertBefore(video, tile.firstChild);
  }

  function removeParticipant(participant) {
    videos.querySelectorAll("[data-room-tile]").forEach((tile) => {
      if (tile.dataset.roomTile.startsWith(participant.sid + "-")) tile.remove();
    });
    videos.querySelectorAll("[data-room-participant]").forEach((audio) => {
      if (audio.dataset.roomParticipant === participant.sid) {
        audio.pause?.();
        audio.srcObject = null;
        audio.remove();
      }
    });
    renderParticipants();
  }

  function resetControls() {
    for (const button of [micButton, cameraButton, shareButton]) {
      button.hidden = true;
      button.disabled = false;
      button.setAttribute("aria-pressed", "false");
    }
    micButton.textContent = "Mikrofonni yoqish";
    cameraButton.textContent = "Kamerani yoqish";
    shareButton.textContent = "Ekranni ulashish";
  }

  async function closeRoom() {
    generation += 1;
    joining = false;
    const closing = room;
    room = null;
    activeRole = null;
    studentPermissions.clear();
    videos.replaceChildren();
    participants.replaceChildren();
    if (byId("roomParticipantCount")) byId("roomParticipantCount").textContent = "0 ishtirokchi";
    resetControls();
    leaveButton.hidden = true;
    startLessonButton.hidden = true;
    endLessonButton.hidden = true;
    lessonStarted = false;
    if (closing) {
      try { await closing.disconnect(); } catch (_) {}
      try { closing.removeAllListeners(); } catch (_) {}
    }
  }

  async function toggle(kind) {
    if (!room || (activeRole !== "teacher" && activeRole !== "student")) return;
    if (activeRole === "student" && kind === "share") return;
    const button = kind === "mic" ? micButton : kind === "camera" ? cameraButton : shareButton;
    button.disabled = true;
    try {
      const current = button.getAttribute("aria-pressed") === "true";
      if (kind === "mic") await room.localParticipant.setMicrophoneEnabled(!current);
      if (kind === "camera") await room.localParticipant.setCameraEnabled(!current);
      if (kind === "share") await room.localParticipant.setScreenShareEnabled(!current);
      if (activeRole === "student") applyLocalPermissions();
      button.setAttribute("aria-pressed", String(!current));
      button.textContent = kind === "mic"
        ? (!current ? "Mikrofonni o‘chirish" : "Mikrofonni yoqish")
        : kind === "camera"
          ? (!current ? "Kamerani o‘chirish" : "Kamerani yoqish")
          : (!current ? "Ekran ulashishni to‘xtatish" : "Ekranni ulashish");
    } catch (error) {
      setStatus(error?.message || "Qurilmani boshqarib bo‘lmadi. Brauzer ruxsatlarini tekshiring.", true);
    } finally {
      button.disabled = false;
    }
  }

  async function connect() {
    if (joining || room) return;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId || "")) {
      setStatus("Dars identifikatori topilmadi. Kabinetdan dars kartasi orqali kiring.", true);
      return;
    }

    joining = true;
    const attempt = ++generation;
    joinButton.disabled = true;
    joinButton.textContent = "Xavfsiz ulanish tayyorlanmoqda…";
    setStatus("Akkaunt va darsga kirish huquqi tekshirilmoqda…");

    let attemptRoom = null;
    try {
      const auth = window.IDEALAB_AUTH;
      if (!auth || typeof auth.configure !== "function") throw new Error("Akkaunt xizmati yuklanmadi. Sahifani yangilang.");
      const setup = auth.configure(window.IDEALAB_CONFIG, window.supabase);
      if (!setup?.ok) throw new Error("Supabase akkaunt xizmati sozlanmagan.");
      const sessionResult = await auth.getSession();
      if (attempt !== generation) return;
      const authSession = sessionResult?.data?.session;
      if (!sessionResult?.ok || !authSession?.access_token) throw new Error("Kirish sessiyasi topilmadi. Qayta kiring.");

      const client = auth.getClient();
      if (!client) throw new Error("Ta’lim xizmati ulanmagan. Sahifani yangilang.");
      const tokenResult = await client.functions.invoke("education-livekit-token", { body: { sessionId } });
      if (attempt !== generation) return;
      if (tokenResult?.error) {
        let serverMessage = tokenResult.data?.error || "";
        const response = tokenResult.error.context;
        if (!serverMessage && response && typeof response.clone === "function") {
          try {
            const payload = await response.clone().json();
            serverMessage = payload?.error || payload?.message || "";
          } catch (_) {}
        }
        throw new Error(serverMessage || tokenResult.error.message || "Darsxonaga kirish ruxsati olinmadi.");
      }
      const data = tokenResult?.data;
      if (!data?.url || !data?.token || !["teacher", "student"].includes(data.role)) {
        throw new Error(data?.error || "Jonli sinfxona hozircha sozlanmagan.");
      }

      activeRole = data.role;
      currentLessonTitle = String(data.lessonTitle || "");
      mountLessonChat(client, data);
      roleLabel.textContent = activeRole === "teacher" ? "Ustoz rejimi" : "O‘quvchi rejimi · ruxsat berilganda mikrofon/kamera";
      byId("roomSchedule").textContent = data.startsAt
        ? new Intl.DateTimeFormat("uz-UZ", {
            dateStyle: "full", timeStyle: "short", timeZone: data.timezone || "Asia/Tashkent"
          }).format(new Date(data.startsAt))
        : "Tasdiqlangan dars";
      if (!livekit) livekit = await import("https://esm.sh/livekit-client@2.15.6");
      if (attempt !== generation) return;

      const { Room, RoomEvent } = livekit;
      attemptRoom = new Room({ adaptiveStream: true, dynacast: true, stopLocalTrackOnUnpublish: true });
      room = attemptRoom;
      attemptRoom.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (room === attemptRoom && attempt === generation) attachTrack(track, participant);
      });
      attemptRoom.on(RoomEvent.TrackUnsubscribed, (track, _publication, participant) => {
        track.detach().forEach((element) => element.remove());
        if (room === attemptRoom && participant) removeParticipantTrack(participant, track);
      });
      attemptRoom.on(RoomEvent.ParticipantConnected, (participant) => {
        if (room !== attemptRoom) return;
        if (activeRole === "teacher" && participant?.identity) {
          studentPermissions.set(participant.identity, permissionSnapshot(participant));
        }
        renderParticipants();
        updatePresenceStatus();
        // A learner may join after the teacher has already started. Replay the
        // current state so the late participant does not remain in "waiting".
        if (activeRole === "teacher" && lessonStarted) {
          const payload = new TextEncoder().encode(JSON.stringify({
            type: "lesson-started",
            sentAt: new Date().toISOString()
          }));
          void attemptRoom.localParticipant.publishData(payload, { reliable: true }).catch(() => {
            setStatus("O‘quvchi qo‘shildi, lekin dars holatini yuborish kechikdi.", true);
          });
        }
      });
      attemptRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
        if (room === attemptRoom) {
          studentPermissions.delete(participant.identity);
          removeParticipant(participant);
          updatePresenceStatus();
        }
      });
      attemptRoom.on(RoomEvent.LocalTrackPublished, (publication, participant) => {
        if (publication.track && room === attemptRoom) attachTrack(publication.track, participant);
        if (room === attemptRoom) renderParticipants();
      });
      attemptRoom.on(RoomEvent.LocalTrackUnpublished, (publication, participant) => {
        publication.track?.detach().forEach((element) => element.remove());
        if (room === attemptRoom && participant && publication.track) {
          removeParticipantTrack(participant, publication.track);
          renderParticipants();
        }
      });
      attemptRoom.on(RoomEvent.TrackPublished, () => { if (room === attemptRoom) renderParticipants(); });
      attemptRoom.on(RoomEvent.TrackUnpublished, () => { if (room === attemptRoom) renderParticipants(); });
      attemptRoom.on(RoomEvent.TrackMuted, () => { if (room === attemptRoom) renderParticipants(); });
      attemptRoom.on(RoomEvent.TrackUnmuted, () => { if (room === attemptRoom) renderParticipants(); });
      if (RoomEvent.ActiveSpeakersChanged) {
        attemptRoom.on(RoomEvent.ActiveSpeakersChanged, () => {
          if (room === attemptRoom && attempt === generation) {
            renderParticipants();
            renderAllSpeakingStates();
          }
        });
      }
      if (RoomEvent.ParticipantPermissionsChanged) {
        attemptRoom.on(RoomEvent.ParticipantPermissionsChanged, () => {
          if (room === attemptRoom) { applyLocalPermissions(); renderParticipants(); }
        });
      }
      attemptRoom.on(RoomEvent.DataReceived, (payload, participant) => {
        if (room !== attemptRoom || attempt !== generation || !participant) return;
        try {
          const event = JSON.parse(new TextDecoder().decode(payload));
          if (event?.type === "lesson-started" && activeRole === "student") {
            lessonStarted = true;
            setStatus("O‘qituvchi darsni boshladi. Dars davom etmoqda.");
          }
          if (event?.type === "lesson-ended" && activeRole === "student") {
            setStatus("Dars yakunlandi. Endi mavzuni AI bilan mustahkamlaymiz.");
            void closeRoom();
            joinButton.hidden = true;
            if (currentLessonTitle) openAiTutor();
            else setStatus("Dars yakunlandi. Bu sinov darsiga AI mustahkamlash uchun tasdiqlangan mavzu biriktirilmagan.");
          }
        } catch (_) {}
      });
      attemptRoom.on(RoomEvent.Reconnecting, () => {
        if (room === attemptRoom && attempt === generation) setStatus("Internet aloqasi tiklanmoqda…");
      });
      attemptRoom.on(RoomEvent.Reconnected, () => {
        if (room === attemptRoom && attempt === generation) {
          renderParticipants();
          renderAllSpeakingStates();
          setStatus("Aloqa tiklandi. Dars davom etmoqda.");
        }
      });
      attemptRoom.on(RoomEvent.Disconnected, () => {
        if (room !== attemptRoom || attempt !== generation) return;
        room = null;
        videos.replaceChildren();
        participants.replaceChildren();
        resetControls();
        leaveButton.hidden = true;
        setStatus("Sinfxonadan uzildingiz. Qayta ulanish uchun tugmani bosing.", true);
        joinButton.hidden = false;
        joinButton.disabled = false;
        joinButton.textContent = "Qayta ulanish";
        try { attemptRoom.removeAllListeners(); } catch (_) {}
      });

      await attemptRoom.connect(data.url, data.token);
      if (attempt !== generation || room !== attemptRoom) {
        try { await attemptRoom.disconnect(); } catch (_) {}
        try { attemptRoom.removeAllListeners(); } catch (_) {}
        return;
      }

      renderParticipants();
      applyLocalPermissions();
      joinButton.hidden = true;
      leaveButton.hidden = false;
      if (activeRole === "teacher") {
        micButton.hidden = false;
        cameraButton.hidden = false;
        shareButton.hidden = false;
        startLessonButton.hidden = false;
        for (const participant of attemptRoom.remoteParticipants.values()) {
          studentPermissions.set(participant.identity, { microphone: false, camera: false });
        }
        renderParticipants();
      }
      updatePresenceStatus();
    } catch (error) {
      if (attempt === generation) {
        if (attemptRoom) {
          if (room === attemptRoom) room = null;
          try { await attemptRoom.disconnect(); } catch (_) {}
          try { attemptRoom.removeAllListeners(); } catch (_) {}
        }
        setStatus(error?.message || "Jonli sinfxonaga ulanib bo‘lmadi.", true);
        leaveButton.hidden = true;
        joinButton.hidden = false;
        joinButton.disabled = false;
        joinButton.textContent = "Qayta urinib ko‘rish";
      }
    } finally {
      if (attempt === generation) joining = false;
    }
  }



  async function openAssessment() {
    const host = byId("liveLessonChat");
    if (!host) return;
    host.replaceChildren();
    const panel = make("section", "panel");
    panel.style.cssText = "margin-top:16px;border-color:rgba(101,216,232,.3);background:linear-gradient(145deg,rgba(101,216,232,.08),rgba(17,22,41,.98))";
    const title = make("h2", "", "Majburiy dars imtihoni");
    title.style.cssText = "font-size:18px;margin:0 0 6px";
    const state = make("p", "schedule", "Ustoz belgilagan imtihon tayyorlanmoqda…");
    state.setAttribute("role", "status"); state.setAttribute("aria-live", "polite");
    panel.append(title, state); host.append(panel);
    const auth = window.IDEALAB_AUTH;
    const client = auth?.getClient?.();
    if (!client) { state.textContent = "Akkaunt xizmati ulanmagan. Sahifani yangilang."; return; }
    const call = async (action, payload) => {
      const result = await client.functions.invoke("education-lesson-assessment", { body: { action, ...payload } });
      if (result?.error || !result?.data) {
        let message = result?.data?.error || "";
        const context = result?.error?.context;
        if (!message && context?.clone) { try { message = (await context.clone().json())?.error || ""; } catch (_) {} }
        throw new Error(message || "Imtihon xizmatiga ulanib bo‘lmadi.");
      }
      return result.data;
    };
    let started;
    try {
      started = await call("start", { sessionId });
    } catch (error) {
      state.textContent = error?.message || "Imtihonni boshlash amalga oshmadi. Ustoz dars rejasini saqlaganini tekshiring.";
      return;
    }
    const questions = Array.isArray(started.questions) ? started.questions : [];
    if (!questions.length) { state.textContent = "Imtihon savollari topilmadi. Ustozga xabar bering."; return; }
    state.textContent = "Mavzu: " + (started.topic || currentLessonTitle) + " · Urinish: " + started.attemptNo;
    const form = make("form", "");
    form.style.cssText = "display:grid;gap:12px;margin-top:12px";
    const answerFields = [];
    questions.forEach((question, index) => {
      const card = make("section", "");
      card.style.cssText = "padding:13px;border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.025)";
      const heading = make("h3", "", (index + 1) + ". " + question.question);
      heading.style.cssText = "font-size:12px;line-height:1.55;margin:0 0 10px";
      card.append(heading);
      if (started.assessmentType === "test") {
        const choices = [];
        (question.options || []).forEach((option, optionIndex) => {
          const label = make("label", "");
          label.style.cssText = "display:flex;gap:8px;align-items:flex-start;padding:8px 9px;margin:5px 0;border:1px solid var(--line);border-radius:8px;color:var(--text);font-size:11px;cursor:pointer";
          const radio = make("input", "");
          radio.type = "radio"; radio.name = "assessment-" + question.id; radio.value = String(optionIndex); radio.required = true;
          label.append(radio, make("span", "", option));
          card.append(label); choices.push(radio);
        });
        answerFields.push({ questionId: question.id, type: "test", controls: choices });
      } else {
        const answer = make("textarea", "");
        answer.rows = started.assessmentType === "oral" ? 3 : 4;
        answer.maxLength = 3000; answer.required = true;
        answer.placeholder = started.assessmentType === "oral" ? "Javobingizni yozing yoki ovoz orqali ayting…" : "Javobingizni batafsil yozing…";
        answer.style.cssText = "width:100%;min-height:76px;padding:10px;border:1px solid var(--line);border-radius:9px;background:#0c1121;color:var(--text);font:12px/1.5 Inter;resize:vertical";
        card.append(answer);
        if (started.assessmentType === "oral") {
          const voice = make("button", "control", "🎙 Ovoz bilan javob berish");
          voice.type = "button"; voice.style.marginTop = "8px";
          const voiceStatus = make("p", "schedule", "Ovoz audio fayl sifatida saqlanmaydi; brauzer nutqni matnga aylantiradi.");
          voiceStatus.style.marginBottom = "0";
          voice.addEventListener("click", () => {
            const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!Recognition) { voiceStatus.textContent = "Bu brauzer ovozdan matnga funksiyasini qo‘llamaydi. Javobni yozing."; return; }
            const recognition = new Recognition();
            recognition.lang = "uz-UZ"; recognition.interimResults = false; recognition.maxAlternatives = 1;
            voice.disabled = true; voice.textContent = "Tinglanmoqda…";
            recognition.onresult = (event) => {
              const spoken = event.results?.[0]?.[0]?.transcript || "";
              answer.value = (answer.value ? answer.value + " " : "") + spoken;
              voiceStatus.textContent = spoken ? "Ovoz matnga aylantirildi. Javobingizni tekshirib, davom eting." : "Nutq aniqlanmadi. Javobni yozib kiriting.";
            };
            recognition.onerror = () => { voiceStatus.textContent = "Ovoz aniqlanmadi. Mikrofon ruxsatini tekshiring yoki javobni yozing."; };
            recognition.onend = () => { voice.disabled = false; voice.textContent = "🎙 Ovoz bilan javob berish"; };
            try { recognition.start(); } catch (_) { voice.disabled = false; voice.textContent = "🎙 Ovoz bilan javob berish"; }
          });
          card.append(voice, voiceStatus);
        }
        answerFields.push({ questionId: question.id, type: "open", control: answer });
      }
      form.append(card);
    });
    const submit = make("button", "primary", "Imtihonni topshirish");
    submit.type = "submit";
    const note = make("p", "schedule", started.assessmentType === "oral"
      ? "Og‘zaki javoblar ovozdan matnga aylantirilishi mumkin. Audio yozib olinmaydi."
      : "Barcha savollarga javob berganingizdan keyin imtihonni topshiring.");
    form.append(note, submit); panel.append(form);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const answers = [];
      for (const field of answerFields) {
        if (field.type === "test") {
          const selected = field.controls.find((control) => control.checked);
          if (!selected) { state.textContent = "Barcha test savollariga javob tanlang."; return; }
          answers.push({ question_id: field.questionId, answer_index: Number(selected.value) });
        } else {
          const value = field.control.value.trim();
          if (value.length < 2) { state.textContent = "Har bir savolga javob kiriting."; field.control.focus(); return; }
          answers.push({ question_id: field.questionId, answer: value });
        }
      }
      submit.disabled = true; submit.textContent = "Baholanmoqda…"; state.textContent = "Javoblar tekshirilmoqda va natija serverga saqlanmoqda…";
      try {
        const result = await call("submit", { attemptId: started.attemptId, answers });
        const outcome = result.result || {};
        form.replaceChildren();
        const score = make("div", "status", outcome.status === "completed"
          ? "Dars to‘liq yakunlandi. Natijangiz: " + outcome.score + "/100"
          : outcome.status === "needs_revision"
            ? "Imtihon topshirildi. Natija: " + outcome.score + "/100. Mavzuni yana mustahkamlab, qayta topshirishingiz mumkin."
            : "Javoblar ustoz ko‘rigiga yuborildi. Natija tasdiqlanishi kutilmoqda.");
        score.style.marginTop = "12px";
        const feedback = make("p", "schedule", outcome.feedback || "Natija saqlandi.");
        feedback.style.whiteSpace = "pre-wrap";
        panel.append(score, feedback);
        if (outcome.status === "needs_revision") {
          const retry = make("button", "primary", "AI bilan mavzuni yana takrorlash");
          retry.type = "button"; retry.style.marginTop = "10px";
          retry.addEventListener("click", openAiTutor);
          panel.append(retry);
        }
      } catch (error) {
        submit.disabled = false; submit.textContent = "Imtihonni topshirish";
        state.textContent = error?.message || "Natijani saqlashda xatolik. Javoblar oynada saqlanib turibdi, qayta urinib ko‘ring.";
      }
    });
  }

  function openAiTutor() {
    if (!sessionId || !currentLessonTitle) return;
    const host = byId("liveLessonChat");
    if (!host) return;
    host.replaceChildren();
    const panel = make("section", "panel");
    panel.style.cssText = "margin-top:16px;border-color:rgba(150,103,255,.35);background:linear-gradient(145deg,rgba(112,72,207,.13),rgba(17,22,41,.98))";
    const title = make("h2", "", "AI bilan mavzuni mustahkamlash");
    title.style.cssText = "font-size:18px;margin:0 0 6px";
    const subtitle = make("p", "", "Tushunmagan joyingizni bemalol so‘rang. AI mavzuni qayta tushuntiradi, misol ko‘rsatadi va siz bilan suhbatlashadi.");
    subtitle.style.cssText = "color:var(--muted);font-size:11px;margin:0 0 12px";
    const topic = make("div", "", "Dars mavzusi: " + (currentLessonTitle || "Bugungi dars"));
    topic.style.cssText = "font-size:11px;color:#d9c9ff;margin-bottom:12px";
    const transcript = make("div", "");
    transcript.style.cssText = "display:grid;gap:9px;max-height:420px;overflow:auto;padding:12px;border:1px solid var(--line);border-radius:12px;background:rgba(0,0,0,.16)";
    const form = make("form", "");
    form.style.cssText = "display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:12px";
    const input = make("textarea", "");
    input.rows = 2; input.maxLength = 1200; input.required = true;
    input.placeholder = "Qaysi joyini tushunmadingiz? Savolingizni yozing…";
    input.setAttribute("aria-label", "AI ustozga savol");
    input.style.cssText = "width:100%;resize:vertical;min-height:46px;padding:11px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px Inter";
    const send = make("button", "primary", "Yuborish");
    send.type = "submit";
    const state = make("p", "schedule", "AI bilan suhbat dars mavzusiga bog‘langan. Suhbat davomida rasmiy baho qo‘yilmaydi.");
    state.setAttribute("role", "status"); state.setAttribute("aria-live", "polite");
    const done = make("button", "primary", "Suhbatni yakunlash");
    done.type = "button"; done.disabled = true; done.style.marginTop = "10px";
    done.addEventListener("click", async () => {
      const auth = window.IDEALAB_AUTH;
      const client = auth?.getClient?.();
      if (!client) { state.textContent = "Akkaunt xizmati ulanmagan. Sahifani yangilang."; return; }
      done.disabled = true;
      done.textContent = "Yakunlanmoqda…";
      state.textContent = "Mustahkamlash bosqichi saqlanmoqda…";
      try {
        const marked = await client.rpc("idea_lab_mark_education_reinforcement_completed", { p_session_id: sessionId });
        if (marked?.error) throw marked.error;
        openAssessment();
      } catch (_) {
        done.disabled = false;
        done.textContent = "Suhbatni yakunlash";
        state.textContent = "Mustahkamlash holatini saqlab bo‘lmadi. Qayta urinib ko‘ring.";
      }
    });
    const history = [];
    function addMessage(role, content) {
      const bubble = make("div", "");
      bubble.style.cssText = "padding:10px 12px;border-radius:10px;max-width:92%;white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;line-height:1.6;" +
        (role === "assistant" ? "background:rgba(150,103,255,.13);border:1px solid rgba(150,103,255,.2);justify-self:start" : "background:rgba(101,216,232,.09);border:1px solid rgba(101,216,232,.16);justify-self:end");
      bubble.textContent = (role === "assistant" ? "AI ustoz: " : "Siz: ") + content;
      transcript.append(bubble); transcript.scrollTop = transcript.scrollHeight;
    }
    addMessage("assistant", "Assalomu alaykum! Bugungi dars — " + (currentLessonTitle || "mavzu") + ". Qaysi qismi tushunarsiz bo‘ldi? Birgalikda bosqichma-bosqich ko‘rib chiqamiz.");
    form.append(input, send);
    panel.append(title, subtitle, topic, transcript, form, state, done);
    host.append(panel);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const question = input.value.trim();
      if (!question || send.disabled) return;
      const auth = window.IDEALAB_AUTH;
      const client = auth?.getClient?.();
      if (!client) { state.textContent = "Akkaunt xizmati ulanmagan. Sahifani yangilang."; return; }
      const historyForRequest = [...history, { role: "user", content: question }].slice(-10);
      history.push({ role: "user", content: question });
      addMessage("user", question);
      input.value = ""; input.disabled = true; send.disabled = true; send.textContent = "AI javob bermoqda…";
      state.textContent = "AI javobi tayyorlanmoqda…";
      try {
        const result = await client.functions.invoke("education-ai-tutor", { body: { sessionId, question, history: historyForRequest } });
        if (result?.error || !result?.data?.answer) {
          const context = result?.error?.context;
          let message = result?.data?.error || "";
          if (!message && context?.clone) { try { message = (await context.clone().json())?.error || ""; } catch (_) {} }
          throw new Error(message || "AI javobini olib bo‘lmadi. Qayta urinib ko‘ring.");
        }
        const answer = String(result.data.answer);
        history.push({ role: "assistant", content: answer });
        addMessage("assistant", answer);
        done.disabled = false;
        state.textContent = "Tushunishingizni tekshirib ko‘ring. Tayyor bo‘lsangiz, majburiy imtihonga o‘ting.";
      } catch (error) {
        history.pop();
        addMessage("assistant", error?.message || "AI bilan bog‘lanib bo‘lmadi. Savolingizni qayta yuboring.");
        state.textContent = "Xatolik yuz berdi. Savolingizni qayta yuborishingiz mumkin.";
        input.value = question;
      } finally {
        input.disabled = false; send.disabled = false; send.textContent = "Yuborish"; input.focus();
      }
    });
  }

  function removeParticipantTrack(participant, track) {
    if (track.kind !== "video") return;
    const key = (participant.isLocal ? "local" : participant.sid) + "-" + (track.sid || "video");
    videos.querySelector('[data-room-tile="' + key + '"]')?.remove();
    renderParticipants();
  }

  async function publishLessonEvent(type) {
    if (!room || activeRole !== "teacher") return;
    const button = type === "lesson-started" ? startLessonButton : endLessonButton;
    button.disabled = true;
    try {
      const payload = new TextEncoder().encode(JSON.stringify({type, sentAt:new Date().toISOString()}));
      await room.localParticipant.publishData(payload, {reliable:true});
      if (type === "lesson-started") {
        lessonStarted = true;
        startLessonButton.hidden = true;
        endLessonButton.hidden = false;
        setStatus("Dars boshlandi. O‘quvchi sinfxonaga qo‘shilishi mumkin.");
      } else {
        setStatus("Dars yakunlandi. Sinfxona yopilmoqda.");
        await closeRoom();
        joinButton.hidden = true;
      }
    } catch (error) {
      setStatus(error?.message || "Dars holatini yuborib bo‘lmadi. Qayta urinib ko‘ring.", true);
    } finally {
      button.disabled = false;
    }
  }

  joinButton.addEventListener("click", connect);
  startLessonButton.addEventListener("click", () => publishLessonEvent("lesson-started"));
  endLessonButton.addEventListener("click", () => publishLessonEvent("lesson-ended"));
  leaveButton.addEventListener("click", async () => {
    if (!room) return;
    await closeRoom();
    roleLabel.textContent = "Rol server tomonidan tekshiriladi";
    joinButton.hidden = false;
    joinButton.disabled = false;
    joinButton.textContent = "Qayta ulanish";
    setStatus("Sinfxonadan chiqdingiz. Zarur bo‘lsa, qayta ulanishingiz mumkin.");
  });
  micButton.addEventListener("click", () => toggle("mic"));
  cameraButton.addEventListener("click", () => toggle("camera"));
  shareButton.addEventListener("click", () => toggle("share"));
  window.addEventListener("pagehide", () => {
    if (room) room.disconnect();
  });

  if (!sessionId) {
    joinButton.disabled = true;
    setStatus("Dars identifikatori yo‘q. Ustoz yoki o‘quvchi kabinetidagi tasdiqlangan darsdan kiring.", true);
  } else {
    setStatus("Dars ma’lumotlari tekshirilmoqda. Jonli xona istalgan vaqtda ochiq.");
  }
})();
