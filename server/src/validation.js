export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, "Identificator invalid.");
  return id;
}

export function requiredText(value, label, min = 1, max = 255) {
  if (typeof value !== "string") throw new HttpError(400, `${label} este obligatoriu.`);
  const text = value.trim();
  if (text.length < min || text.length > max) {
    throw new HttpError(400, `${label} trebuie să aibă între ${min} și ${max} caractere.`);
  }
  return text;
}

export function optionalText(value, label, max = 1000) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) {
    throw new HttpError(400, `${label} nu poate depăși ${max} caractere.`);
  }
  return value.trim() || null;
}

export function positiveInteger(value, label, max = 20) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) {
    throw new HttpError(400, `${label} trebuie să fie un număr întreg între 1 și ${max}.`);
  }
  return number;
}

export function validDate(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${label} trebuie să fie o dată validă în formatul AAAA-LL-ZZ.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${label} nu este o dată calendaristică validă.`);
  }
  return value;
}

export function dateRange(start, end) {
  if (start >= end) throw new HttpError(400, "Data de final trebuie să fie după data de început.");
}

export function validEmail(value) {
  const email = requiredText(value, "Email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Adresa de email nu este validă.");
  return email;
}

export function positivePrice(value) {
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
    throw new HttpError(400, "Prețul trebuie să fie mai mare decât 0 și cel mult 1.000.000 RON.");
  }
  return Math.round(price * 100) / 100;
}

export function roomActive(value) {
  if (typeof value !== "boolean" && value !== 0 && value !== 1) {
    throw new HttpError(400, "Starea camerei trebuie să fie activă sau inactivă.");
  }
  return Boolean(value);
}
