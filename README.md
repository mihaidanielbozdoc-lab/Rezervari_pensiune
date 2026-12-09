# Aplicație de rezervări pentru pensiune

Aplicație full-stack cu React, API REST Node.js/Express și MySQL. Administrarea include camere, perioade de disponibilitate și rezervări. Rezervările confirmate nu se pot suprapune pentru aceeași cameră; API-ul validează datele și serializează verificarea pe cameră în tranzacții MySQL.

## Cerințe

- Node.js 20 sau mai nou
- MySQL 8.0 sau MySQL Server compatibil
- MySQL Workbench (opțional, pentru administrarea bazei de date)

## Configurare bază de date

1. Pornește MySQL Server și deschide `database/schema.sql` în MySQL Workbench.
2. Rulează scriptul. Acesta creează baza `rezervari_pensiune` și tabelele `rooms`, `availability_periods` și `reservations`, legate prin chei externe.
3. Copiază `server/.env.example` în `server/.env` și completează utilizatorul/parola MySQL.

```env
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=parola_ta_mysql
DB_NAME=rezervari_pensiune
```

## Instalare și pornire

Din directorul proiectului:

```bash
npm install
npm run dev
```

Interfața React este la `http://localhost:5173`, iar API-ul la `http://localhost:3001/api`. Verificarea conexiunii API și MySQL este disponibilă la `http://localhost:3001/api/health`.

Pentru compilarea interfeței:

```bash
npm run build
```

## API REST

| Metodă | Rută | Acțiune |
|---|---|---|
| GET, POST | `/api/rooms` | Listează / creează camere |
| PUT, DELETE | `/api/rooms/:id` | Actualizează / șterge o cameră |
| GET, POST | `/api/availability` | Listează / creează perioade |
| PUT, DELETE | `/api/availability/:id` | Actualizează / șterge o perioadă |
| GET, POST | `/api/reservations` | Listează / creează rezervări |
| PUT, DELETE | `/api/reservations/:id` | Actualizează / șterge o rezervare |

Datele se introduc prin interfață, după pornirea aplicației. O perioadă este definită cu început inclusiv și final exclusiv, la fel ca intervalul unei rezervări (check-out-ul poate coincide cu check-in-ul următorului sejur). Perioadele nu se pot șterge dacă sunt folosite de rezervări; rezervările confirmate aflate în afara unui interval împiedică restrângerea lui.
