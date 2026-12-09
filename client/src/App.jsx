import { useCallback, useEffect, useMemo, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
const tabs = [
  { id: "overview", label: "Prezentare", icon: "⌂" },
  { id: "reservations", label: "Rezervări", icon: "▣" },
  { id: "rooms", label: "Camere", icon: "▤" },
  { id: "availability", label: "Disponibilitate", icon: "▦" }
];

const emptyRoom = { name: "", description: "", capacity: 2, price_per_night: "", active: true };
const emptyAvailability = { room_id: "", start_date: "", end_date: "", label: "" };
const emptyReservation = {
  room_id: "",
  availability_period_id: "",
  guest_name: "",
  email: "",
  guest_count: 1,
  check_in: "",
  check_out: "",
  status: "confirmed",
  notes: ""
};

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "A apărut o eroare la comunicarea cu serverul.");
  return body;
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("ro-RO", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${String(value).slice(0, 10)}T12:00:00`));
}

function money(value) {
  return new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON", maximumFractionDigits: 0 })
    .format(Number(value) || 0);
}

function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [rooms, setRooms] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null);
  const [roomForm, setRoomForm] = useState(emptyRoom);
  const [availabilityForm, setAvailabilityForm] = useState(emptyAvailability);
  const [reservationForm, setReservationForm] = useState(emptyReservation);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [roomData, availabilityData, reservationData] = await Promise.all([
        request("/rooms"),
        request("/availability"),
        request("/reservations")
      ]);
      setRooms(roomData);
      setAvailability(availabilityData);
      setReservations(reservationData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const availableForRoom = useMemo(
    () => availability.filter((period) => String(period.room_id) === String(reservationForm.room_id)),
    [availability, reservationForm.room_id]
  );
  const activeReservations = reservations.filter((item) => item.status !== "cancelled");
  const upcoming = activeReservations.filter((item) => item.check_in >= new Date().toISOString().slice(0, 10));
  const occupancy = rooms.length
    ? Math.round((new Set(activeReservations.map((item) => item.room_id)).size / rooms.length) * 100)
    : 0;

  function resetForms() {
    setEditing(null);
    setRoomForm(emptyRoom);
    setAvailabilityForm(emptyAvailability);
    setReservationForm(emptyReservation);
  }

  function beginEdit(type, item) {
    setEditing({ type, id: item.id });
    if (type === "room") {
      setRoomForm({
        name: item.name,
        description: item.description || "",
        capacity: item.capacity,
        price_per_night: item.price_per_night,
        active: Boolean(item.active)
      });
      setActiveTab("rooms");
    } else if (type === "availability") {
      setAvailabilityForm({
        room_id: String(item.room_id),
        start_date: String(item.start_date).slice(0, 10),
        end_date: String(item.end_date).slice(0, 10),
        label: item.label || ""
      });
      setActiveTab("availability");
    } else {
      setReservationForm({
        room_id: String(item.room_id),
        availability_period_id: String(item.availability_period_id),
        guest_name: item.guest_name,
        email: item.email,
        guest_count: item.guest_count,
        check_in: String(item.check_in).slice(0, 10),
        check_out: String(item.check_out).slice(0, 10),
        status: item.status,
        notes: item.notes || ""
      });
      setActiveTab("reservations");
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function save(type, event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    const form = type === "room" ? roomForm : type === "availability" ? availabilityForm : reservationForm;
    const path = type === "room" ? "/rooms" : type === "availability" ? "/availability" : "/reservations";
    const body = type === "room"
      ? { ...form, capacity: Number(form.capacity), price_per_night: Number(form.price_per_night) }
      : type === "availability"
        ? { ...form, room_id: Number(form.room_id) }
        : {
            ...form,
            room_id: Number(form.room_id),
            availability_period_id: Number(form.availability_period_id),
            guest_count: Number(form.guest_count)
          };
    try {
      await request(`${path}${editing?.type === type ? `/${editing.id}` : ""}`, {
        method: editing?.type === type ? "PUT" : "POST",
        body: JSON.stringify(body)
      });
      resetForms();
      await refresh();
      setNotice(editing?.type === type ? "Modificările au fost salvate." : "Elementul a fost adăugat.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(type, id) {
    const labels = { room: "camera", availability: "perioada", reservation: "rezervarea" };
    if (!window.confirm(`Sigur dorești să ștergi ${labels[type]}?`)) return;
    const path = type === "room" ? "/rooms" : type === "availability" ? "/availability" : "/reservations";
    setError("");
    setNotice("");
    try {
      await request(`${path}/${id}`, { method: "DELETE" });
      if (editing?.type === type && editing.id === id) resetForms();
      await refresh();
      setNotice("Elementul a fost șters.");
    } catch (err) {
      setError(err.message);
    }
  }

  const pageTitle = tabs.find((tab) => tab.id === activeTab)?.label;
  const reservationFormUI = (compact = false) => (
    <form className={`form-grid${compact ? " form-grid--compact" : ""}`} onSubmit={(event) => save("reservation", event)}>
      <label>Nume oaspete<input required minLength="2" maxLength="120" value={reservationForm.guest_name} onChange={(e) => setReservationForm({ ...reservationForm, guest_name: e.target.value })} placeholder="Ex. Andrei Popescu" /></label>
      <label>Email<input required type="email" value={reservationForm.email} onChange={(e) => setReservationForm({ ...reservationForm, email: e.target.value })} placeholder="nume@email.ro" /></label>
      <label>Camera<select required value={reservationForm.room_id} onChange={(e) => setReservationForm({ ...reservationForm, room_id: e.target.value, availability_period_id: "" })}><option value="">Alege camera</option>{rooms.filter((room) => room.active).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label>Perioadă disponibilă<select required value={reservationForm.availability_period_id} onChange={(e) => setReservationForm({ ...reservationForm, availability_period_id: e.target.value })}><option value="">Alege perioada</option>{availableForRoom.map((period) => <option key={period.id} value={period.id}>{formatDate(period.start_date)} – {formatDate(period.end_date)}</option>)}</select></label>
      <label>Check-in<input required type="date" value={reservationForm.check_in} onChange={(e) => setReservationForm({ ...reservationForm, check_in: e.target.value })} /></label>
      <label>Check-out<input required type="date" value={reservationForm.check_out} onChange={(e) => setReservationForm({ ...reservationForm, check_out: e.target.value })} /></label>
      <label>Număr persoane<input required type="number" min="1" max="20" value={reservationForm.guest_count} onChange={(e) => setReservationForm({ ...reservationForm, guest_count: e.target.value })} /></label>
      {editing?.type === "reservation" && <label>Status<select value={reservationForm.status} onChange={(e) => setReservationForm({ ...reservationForm, status: e.target.value })}><option value="confirmed">Confirmată</option><option value="cancelled">Anulată</option></select></label>}
      <label className="form-grid__wide">Note (opțional)<textarea rows="2" maxLength="1000" value={reservationForm.notes} onChange={(e) => setReservationForm({ ...reservationForm, notes: e.target.value })} placeholder="Cerințe speciale..." /></label>
      <div className="form-actions form-grid__wide"><button className="button button--primary" disabled={saving}>{saving ? "Se salvează..." : editing?.type === "reservation" ? "Salvează rezervarea" : "Adaugă rezervarea"}</button>{editing?.type === "reservation" && <button type="button" className="button button--plain" onClick={resetForms}>Renunță</button>}</div>
    </form>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setActiveTab("overview"); }}>
          <span className="brand-mark">R</span><span><strong>Rezervări pensiune</strong><small>APLICAȚIE DE REZERVĂRI</small></span>
        </a>
        <div className="nav-caption">MENIU PRINCIPAL</div>
        <nav className="main-nav" aria-label="Navigare principală">
          {tabs.map((tab) => <button key={tab.id} className={`nav-item${activeTab === tab.id ? " nav-item--active" : ""}`} onClick={() => { setActiveTab(tab.id); resetForms(); }}><span className="nav-icon">{tab.icon}</span>{tab.label}{tab.id === "reservations" && <span className="nav-count">{upcoming.length}</span>}</button>)}
        </nav>
        <div className="sidebar-bottom"><span className="online-dot" />Sistem conectat<span className="sidebar-version">Panou de administrare</span></div>
      </aside>

      <main className="main-area">
        <header className="topbar"><div className="breadcrumb">Rezervări pensiune <span>/</span> <strong>{pageTitle}</strong></div><div className="topbar-right"><span className="today-label">{new Intl.DateTimeFormat("ro-RO", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</span><div className="avatar">RP</div></div></header>
        <section className="page-content">
          <div className="page-heading"><div><div className="eyebrow">APLICAȚIE DE REZERVĂRI PENTRU PENSIUNE</div><h1>{activeTab === "overview" ? "Panou de administrare" : pageTitle}</h1><p>{activeTab === "overview" ? "Gestionează simplu activitatea pensiunii tale." : "Gestionează informațiile și actualizează datele pensiunii."}</p></div><span className="heading-date">{formatDate(new Date().toISOString().slice(0, 10))}</span></div>
          {error && <div className="alert alert--error" role="alert"><span>!</span>{error}<button onClick={() => setError("")} aria-label="Închide">×</button></div>}
          {notice && <div className="alert alert--success" role="status"><span>✓</span>{notice}<button onClick={() => setNotice("")} aria-label="Închide">×</button></div>}

          {loading && <div className="loading-state">Se încarcă datele pensiunii...</div>}
          {!loading && activeTab === "overview" && <>
            <div className="stats-grid">
              <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon--olive">▤</span><span className="stat-trend">Inventar</span></div><div className="stat-value">{rooms.length}</div><div className="stat-label">Camere în total</div><div className="stat-foot">{rooms.filter((room) => room.active).length} disponibile pentru rezervare</div></article>
              <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon--sand">▣</span><span className="stat-trend">Înregistrate</span></div><div className="stat-value">{upcoming.length}</div><div className="stat-label">Rezervări viitoare</div><div className="stat-foot">{activeReservations.length} rezervări active în total</div></article>
              <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon--blue">▦</span><span className="stat-trend">Calendar</span></div><div className="stat-value">{availability.length}</div><div className="stat-label">Perioade disponibile</div><div className="stat-foot">Intervale configurate pentru camere</div></article>
              <article className="stat-card"><div className="stat-top"><span className="stat-icon stat-icon--rose">◷</span><span className="stat-trend">Estimativ</span></div><div className="stat-value">{occupancy}<small>%</small></div><div className="stat-label">Camere rezervate</div><div className="stat-foot">Camere cu cel puțin o rezervare activă</div></article>
            </div>
            <div className="content-grid">
              <section className="panel panel--wide"><div className="panel-header"><div><h2>Rezervări recente</h2><p>Ultimele rezervări înregistrate</p></div><button className="text-button" onClick={() => setActiveTab("reservations")}>Vezi toate <span>→</span></button></div>
                {reservations.length ? <div className="table-wrap"><table><thead><tr><th>OASPETE</th><th>CAMERĂ</th><th>PERIOADĂ</th><th>STATUS</th><th></th></tr></thead><tbody>{reservations.slice(0, 5).map((item) => <tr key={item.id}><td><div className="guest-cell"><span className="guest-avatar">{item.guest_name?.slice(0, 1).toUpperCase()}</span><span><strong>{item.guest_name}</strong><small>{item.email}</small></span></div></td><td>{item.room_name}</td><td>{formatDate(item.check_in)} – {formatDate(item.check_out)}</td><td><StatusBadge status={item.status} /></td><td><button className="icon-button" title="Editează" onClick={() => beginEdit("reservation", item)}>···</button></td></tr>)}</tbody></table></div> : <EmptyState text="Nu există încă rezervări." action="Adaugă prima rezervare" onClick={() => { setActiveTab("reservations"); resetForms(); }} />}</section>
              <section className="panel"><div className="panel-header"><div><h2>Camerele tale</h2><p>Rezumatul spațiilor de cazare</p></div><button className="icon-button" title="Camere" onClick={() => setActiveTab("rooms")}>···</button></div>
                {rooms.length ? <div className="room-mini-list">{rooms.slice(0, 4).map((room) => <div className="room-mini" key={room.id}><span className="room-thumbnail">⌂</span><span className="room-mini-info"><strong>{room.name}</strong><small>{room.capacity} persoane · {money(room.price_per_night)} / noapte</small></span><span className={`tiny-status${room.active ? "" : " tiny-status--off"}`} /></div>)}</div> : <EmptyState text="Adaugă camere pentru a începe." action="Gestionează camerele" onClick={() => setActiveTab("rooms")} />}</section>
            </div>
          </>}

          {!loading && activeTab === "reservations" && <div className="content-grid content-grid--manage">
            <section className="panel panel--form"><div className="panel-header"><div><h2>{editing?.type === "reservation" ? "Editează rezervarea" : "Rezervare nouă"}</h2><p>Completează datele oaspetelui și sejurului</p></div></div>{reservationFormUI()}</section>
            <section className="panel panel--wide"><div className="panel-header"><div><h2>Toate rezervările</h2><p>{reservations.length} înregistrări · date sincronizate cu serverul</p></div></div>
              {reservations.length ? <div className="table-wrap"><table><thead><tr><th>OASPETE</th><th>CAMERĂ</th><th>CHECK-IN / OUT</th><th>PERSOANE</th><th>STATUS</th><th>ACȚIUNI</th></tr></thead><tbody>{reservations.map((item) => <tr key={item.id}><td><div className="guest-cell"><span className="guest-avatar">{item.guest_name?.slice(0, 1).toUpperCase()}</span><span><strong>{item.guest_name}</strong><small>{item.email}</small></span></div></td><td>{item.room_name}</td><td>{formatDate(item.check_in)}<small className="cell-subline">până la {formatDate(item.check_out)}</small></td><td>{item.guest_count}</td><td><StatusBadge status={item.status} /></td><td><ActionButtons onEdit={() => beginEdit("reservation", item)} onDelete={() => remove("reservation", item.id)} /></td></tr>)}</tbody></table></div> : <EmptyState text="Nu există rezervări înregistrate." />}</section>
          </div>}

          {!loading && activeTab === "rooms" && <div className="content-grid content-grid--manage">
            <section className="panel panel--form"><div className="panel-header"><div><h2>{editing?.type === "room" ? "Editează camera" : "Adaugă o cameră"}</h2><p>Configurează detaliile spațiului de cazare</p></div></div>
              <form className="form-grid form-grid--single" onSubmit={(event) => save("room", event)}>
                <label>Numele camerei<input required minLength="2" maxLength="100" value={roomForm.name} onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })} placeholder="Ex. Camera Bujor" /></label>
                <label>Descriere<textarea rows="3" maxLength="1000" value={roomForm.description} onChange={(e) => setRoomForm({ ...roomForm, description: e.target.value })} placeholder="Descriere scurtă a camerei..." /></label>
                <div className="form-grid form-grid--compact"><label>Capacitate<input required type="number" min="1" max="20" value={roomForm.capacity} onChange={(e) => setRoomForm({ ...roomForm, capacity: e.target.value })} /></label><label>Preț / noapte (RON)<input required type="number" min="0.01" step="0.01" value={roomForm.price_per_night} onChange={(e) => setRoomForm({ ...roomForm, price_per_night: e.target.value })} placeholder="250" /></label></div>
                <label className="checkbox-label"><input type="checkbox" checked={roomForm.active} onChange={(e) => setRoomForm({ ...roomForm, active: e.target.checked })} /> Camera este activă</label>
                <div className="form-actions"><button className="button button--primary" disabled={saving}>{saving ? "Se salvează..." : editing?.type === "room" ? "Salvează camera" : "Adaugă camera"}</button>{editing?.type === "room" && <button type="button" className="button button--plain" onClick={resetForms}>Renunță</button>}</div>
              </form>
            </section>
            <section className="panel panel--wide"><div className="panel-header"><div><h2>Camerele pensiunii</h2><p>{rooms.length} camere configurate</p></div></div>
              {rooms.length ? <div className="table-wrap"><table><thead><tr><th>CAMERĂ</th><th>CAPACITATE</th><th>PREȚ / NOAPTE</th><th>STATUS</th><th>ACȚIUNI</th></tr></thead><tbody>{rooms.map((room) => <tr key={room.id}><td><div className="room-name-cell"><span className="room-thumbnail">⌂</span><span><strong>{room.name}</strong><small>{room.description || "Fără descriere"}</small></span></div></td><td>{room.capacity} persoane</td><td><strong>{money(room.price_per_night)}</strong></td><td><span className={`status-badge ${room.active ? "status-badge--confirmed" : "status-badge--cancelled"}`}>{room.active ? "Activă" : "Inactivă"}</span></td><td><ActionButtons onEdit={() => beginEdit("room", room)} onDelete={() => remove("room", room.id)} /></td></tr>)}</tbody></table></div> : <EmptyState text="Nu ai adăugat camere încă." />}</section>
          </div>}

          {!loading && activeTab === "availability" && <div className="content-grid content-grid--manage">
            <section className="panel panel--form"><div className="panel-header"><div><h2>{editing?.type === "availability" ? "Editează perioada" : "Adaugă disponibilitate"}</h2><p>Definește intervalele în care se pot face rezervări</p></div></div>
              <form className="form-grid form-grid--single" onSubmit={(event) => save("availability", event)}>
                <label>Camera<select required value={availabilityForm.room_id} onChange={(e) => setAvailabilityForm({ ...availabilityForm, room_id: e.target.value })}><option value="">Alege camera</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
                <label>Etichetă (opțional)<input maxLength="100" value={availabilityForm.label} onChange={(e) => setAvailabilityForm({ ...availabilityForm, label: e.target.value })} placeholder="Ex. Sezon de vară" /></label>
                <label>Începutul perioadei<input required type="date" value={availabilityForm.start_date} onChange={(e) => setAvailabilityForm({ ...availabilityForm, start_date: e.target.value })} /></label>
                <label>Finalul perioadei<input required type="date" value={availabilityForm.end_date} onChange={(e) => setAvailabilityForm({ ...availabilityForm, end_date: e.target.value })} /></label>
                <div className="form-actions"><button className="button button--primary" disabled={saving}>{saving ? "Se salvează..." : editing?.type === "availability" ? "Salvează perioada" : "Adaugă perioada"}</button>{editing?.type === "availability" && <button type="button" className="button button--plain" onClick={resetForms}>Renunță</button>}</div>
              </form>
            </section>
            <section className="panel panel--wide"><div className="panel-header"><div><h2>Perioade de disponibilitate</h2><p>{availability.length} intervale configurate</p></div></div>
              {availability.length ? <div className="table-wrap"><table><thead><tr><th>CAMERĂ</th><th>INTERVAL</th><th>ETICHETĂ</th><th>ACȚIUNI</th></tr></thead><tbody>{availability.map((period) => <tr key={period.id}><td><strong>{period.room_name}</strong></td><td>{formatDate(period.start_date)} – {formatDate(period.end_date)}</td><td>{period.label || "—"}</td><td><ActionButtons onEdit={() => beginEdit("availability", period)} onDelete={() => remove("availability", period.id)} /></td></tr>)}</tbody></table></div> : <EmptyState text="Configurează o perioadă pentru a permite rezervări." />}</section>
          </div>}
          <footer className="page-footer"><span>Aplicație de rezervări pentru pensiune</span><span>Administrare camere, disponibilitate și rezervări</span></footer>
        </section>
      </main>
    </div>
  );
}

function StatusBadge({ status }) {
  const cancelled = status === "cancelled";
  return <span className={`status-badge ${cancelled ? "status-badge--cancelled" : "status-badge--confirmed"}`}><span />{cancelled ? "Anulată" : "Confirmată"}</span>;
}

function ActionButtons({ onEdit, onDelete }) {
  return <div className="action-buttons"><button className="action-button" onClick={onEdit} aria-label="Editează">✎</button><button className="action-button action-button--delete" onClick={onDelete} aria-label="Șterge">×</button></div>;
}

function EmptyState({ text, action, onClick }) {
  return <div className="empty-state"><span className="empty-icon">⌂</span><p>{text}</p>{action && <button className="text-button" onClick={onClick}>{action} →</button>}</div>;
}

export default App;
