import { Router } from "express";
import pool from "./db.js";
import {
  dateRange,
  HttpError,
  optionalText,
  positiveInteger,
  positivePrice,
  requireId,
  requiredText,
  roomActive,
  validDate,
  validEmail
} from "./validation.js";

const router = Router();
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function lockRooms(connection, roomIds) {
  const ids = [...new Set(roomIds)].sort((a, b) => a - b);
  for (const id of ids) {
    const [rows] = await connection.execute("SELECT id FROM rooms WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length) throw new HttpError(404, "Camera selectată nu există.");
  }
}

async function ensureAvailability(connection, roomId, periodId, start, end) {
  const [periods] = await connection.execute(
    `SELECT id, start_date, end_date FROM availability_periods
     WHERE id = ? AND room_id = ? FOR UPDATE`,
    [periodId, roomId]
  );
  const period = periods[0];
  if (!period) throw new HttpError(400, "Perioada selectată nu aparține camerei.");
  if (start < period.start_date || end > period.end_date) {
    throw new HttpError(400, "Sejurul trebuie să fie inclus în perioada de disponibilitate selectată.");
  }
}

async function ensureNoOverlap(connection, roomId, start, end, excludeId = null) {
  const [conflicts] = await connection.execute(
    `SELECT id FROM reservations
     WHERE room_id = ? AND status = 'confirmed'
       AND check_in < ? AND check_out > ?
       AND (? IS NULL OR id <> ?)
     LIMIT 1`,
    [roomId, end, start, excludeId, excludeId]
  );
  if (conflicts.length) throw new HttpError(409, "Camera este deja rezervată pentru o parte din intervalul ales.");
}

function reservationInput(body) {
  const roomId = requireId(body.room_id);
  const periodId = requireId(body.availability_period_id);
  const guestName = requiredText(body.guest_name, "Numele oaspetelui", 2, 120);
  const email = validEmail(body.email);
  const guestCount = positiveInteger(body.guest_count, "Numărul de persoane");
  const checkIn = validDate(body.check_in, "Check-in");
  const checkOut = validDate(body.check_out, "Check-out");
  dateRange(checkIn, checkOut);
  const status = body.status == null ? "confirmed" : body.status;
  if (!["confirmed", "cancelled"].includes(status)) throw new HttpError(400, "Statusul rezervării nu este valid.");
  return {
    roomId,
    periodId,
    guestName,
    email,
    guestCount,
    checkIn,
    checkOut,
    status,
    notes: optionalText(body.notes, "Note", 1000)
  };
}

router.get("/rooms", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT r.id, r.name, r.description, r.capacity, r.price_per_night, r.active,
      r.created_at, COUNT(DISTINCT a.id) AS availability_count
     FROM rooms r LEFT JOIN availability_periods a ON a.room_id = r.id
     GROUP BY r.id ORDER BY r.name`
  );
  res.json(rows);
}));

router.post("/rooms", asyncHandler(async (req, res) => {
  const name = requiredText(req.body.name, "Numele camerei", 2, 100);
  const description = optionalText(req.body.description, "Descriere", 1000);
  const capacity = positiveInteger(req.body.capacity, "Capacitatea camerei");
  const price = positivePrice(req.body.price_per_night);
  const active = req.body.active == null ? true : roomActive(req.body.active);
  const [result] = await pool.execute(
    "INSERT INTO rooms (name, description, capacity, price_per_night, active) VALUES (?, ?, ?, ?, ?)",
    [name, description, capacity, price, active]
  );
  res.status(201).json({ id: result.insertId, name, description, capacity, price_per_night: price, active });
}));

router.put("/rooms/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const name = requiredText(req.body.name, "Numele camerei", 2, 100);
  const description = optionalText(req.body.description, "Descriere", 1000);
  const capacity = positiveInteger(req.body.capacity, "Capacitatea camerei");
  const price = positivePrice(req.body.price_per_night);
  const active = roomActive(req.body.active);
  const [existing] = await pool.execute("SELECT id FROM rooms WHERE id = ?", [id]);
  if (!existing.length) throw new HttpError(404, "Camera nu a fost găsită.");
  await pool.execute(
    "UPDATE rooms SET name = ?, description = ?, capacity = ?, price_per_night = ?, active = ? WHERE id = ?",
    [name, description, capacity, price, active, id]
  );
  res.json({ id, name, description, capacity, price_per_night: price, active });
}));

router.delete("/rooms/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const [result] = await pool.execute("DELETE FROM rooms WHERE id = ?", [id]);
  if (!result.affectedRows) throw new HttpError(404, "Camera nu a fost găsită.");
  res.status(204).end();
}));

router.get("/availability", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT a.id, a.room_id, r.name AS room_name, a.start_date, a.end_date, a.label, a.created_at
     FROM availability_periods a JOIN rooms r ON r.id = a.room_id
     ORDER BY a.start_date, r.name`
  );
  res.json(rows);
}));

router.post("/availability", asyncHandler(async (req, res) => {
  const roomId = requireId(req.body.room_id);
  const start = validDate(req.body.start_date, "Data de început");
  const end = validDate(req.body.end_date, "Data de final");
  dateRange(start, end);
  const label = optionalText(req.body.label, "Eticheta", 100);
  const [result] = await pool.execute(
    "INSERT INTO availability_periods (room_id, start_date, end_date, label) VALUES (?, ?, ?, ?)",
    [roomId, start, end, label]
  );
  res.status(201).json({ id: result.insertId, room_id: roomId, start_date: start, end_date: end, label });
}));

router.put("/availability/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const roomId = requireId(req.body.room_id);
  const start = validDate(req.body.start_date, "Data de început");
  const end = validDate(req.body.end_date, "Data de final");
  dateRange(start, end);
  const label = optionalText(req.body.label, "Eticheta", 100);
  await withTransaction(async (connection) => {
    await lockRooms(connection, [roomId]);
    const [periodRows] = await connection.execute(
      "SELECT id, room_id FROM availability_periods WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!periodRows.length) throw new HttpError(404, "Perioada de disponibilitate nu a fost găsită.");
    const [outsideReservations] = await connection.execute(
      `SELECT id FROM reservations
       WHERE availability_period_id = ? AND status = 'confirmed'
         AND (room_id <> ? OR check_in < ? OR check_out > ?) LIMIT 1`,
      [id, roomId, start, end]
    );
    if (outsideReservations.length) {
      throw new HttpError(409, "Perioada nu poate fi modificată: există rezervări confirmate în afara noului interval.");
    }
    await connection.execute(
      "UPDATE availability_periods SET room_id = ?, start_date = ?, end_date = ?, label = ? WHERE id = ?",
      [roomId, start, end, label, id]
    );
  });
  res.json({ id, room_id: roomId, start_date: start, end_date: end, label });
}));

router.delete("/availability/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const [result] = await pool.execute("DELETE FROM availability_periods WHERE id = ?", [id]);
  if (!result.affectedRows) throw new HttpError(404, "Perioada de disponibilitate nu a fost găsită.");
  res.status(204).end();
}));

router.get("/reservations", asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT b.id, b.room_id, b.availability_period_id, r.name AS room_name,
      b.guest_name, b.email, b.guest_count, b.check_in, b.check_out,
      b.status, b.notes, b.created_at
     FROM reservations b JOIN rooms r ON r.id = b.room_id
     ORDER BY b.check_in DESC, b.id DESC`
  );
  res.json(rows);
}));

router.post("/reservations", asyncHandler(async (req, res) => {
  const input = reservationInput(req.body);
  const id = await withTransaction(async (connection) => {
    await lockRooms(connection, [input.roomId]);
    const [rooms] = await connection.execute("SELECT active, capacity FROM rooms WHERE id = ?", [input.roomId]);
    if (!rooms[0].active) throw new HttpError(409, "Camera este momentan inactivă.");
    if (input.guestCount > rooms[0].capacity) throw new HttpError(400, "Numărul de persoane depășește capacitatea camerei.");
    await ensureAvailability(connection, input.roomId, input.periodId, input.checkIn, input.checkOut);
    if (input.status === "confirmed") {
      await ensureNoOverlap(connection, input.roomId, input.checkIn, input.checkOut);
    }
    const [result] = await connection.execute(
      `INSERT INTO reservations
       (room_id, availability_period_id, guest_name, email, guest_count, check_in, check_out, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [input.roomId, input.periodId, input.guestName, input.email, input.guestCount, input.checkIn, input.checkOut, input.status, input.notes]
    );
    return result.insertId;
  });
  res.status(201).json({ id, ...input });
}));

router.put("/reservations/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const input = reservationInput(req.body);
  await withTransaction(async (connection) => {
    const [existingRows] = await connection.execute(
      "SELECT room_id FROM reservations WHERE id = ? FOR UPDATE",
      [id]
    );
    if (!existingRows.length) throw new HttpError(404, "Rezervarea nu a fost găsită.");
    await lockRooms(connection, [existingRows[0].room_id, input.roomId]);
    const [rooms] = await connection.execute("SELECT active, capacity FROM rooms WHERE id = ?", [input.roomId]);
    if (!rooms[0].active) throw new HttpError(409, "Camera este momentan inactivă.");
    if (input.guestCount > rooms[0].capacity) throw new HttpError(400, "Numărul de persoane depășește capacitatea camerei.");
    await ensureAvailability(connection, input.roomId, input.periodId, input.checkIn, input.checkOut);
    if (input.status === "confirmed") {
      await ensureNoOverlap(connection, input.roomId, input.checkIn, input.checkOut, id);
    }
    await connection.execute(
      `UPDATE reservations SET room_id = ?, availability_period_id = ?, guest_name = ?,
       email = ?, guest_count = ?, check_in = ?, check_out = ?, status = ?, notes = ?
       WHERE id = ?`,
      [input.roomId, input.periodId, input.guestName, input.email, input.guestCount, input.checkIn, input.checkOut, input.status, input.notes, id]
    );
  });
  res.json({ id, ...input });
}));

router.delete("/reservations/:id", asyncHandler(async (req, res) => {
  const id = requireId(req.params.id);
  const [result] = await pool.execute("DELETE FROM reservations WHERE id = ?", [id]);
  if (!result.affectedRows) throw new HttpError(404, "Rezervarea nu a fost găsită.");
  res.status(204).end();
}));

export default router;
