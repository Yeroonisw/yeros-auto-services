import { useState } from "react";
import { Link } from "react-router-dom";
import { Phone, Navigation, ChevronRight } from "lucide-react";
import "./ShopAgenda.css";

const timeZone = "America/New_York";
const day = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" });
const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });

export default function ShopAgenda({ appointments }) {
  const [todayOnly, setTodayOnly] = useState(false);
  const today = day.format(new Date());
  const visits = appointments.filter(a => Number.isFinite(Date.parse(a.scheduledAt)));
  const isToday = a => day.format(new Date(a.scheduledAt)) === today;
  const visible = todayOnly ? visits.filter(isToday) : visits;

  return <div className="shop-agenda">
    <div className="shop-range" role="group" aria-label="Appointment dates">
      <button aria-pressed={!todayOnly} onClick={() => setTodayOnly(false)}>Next 7 days</button>
      <button aria-pressed={todayOnly} onClick={() => setTodayOnly(true)}>Today</button>
      <small>Eastern time</small>
    </div>
    <div className="shop-visits">
      {visible.map(a => {
        const date = new Date(a.scheduledAt);
        const phone = String(a.customer?.phone || "").replace(/[^+0-9]/g, "");
        const address = a.location?.trim();
        const name = a.customer?.name || a.title;
        return <section key={a._id}>
          <Link to={"/appointments/" + a._id}>
            <time dateTime={date.toISOString()}>{isToday(a) ? "Today" : day.format(date)}<b>{time.format(date)}</b></time>
            <span><strong>{a.title || "Service visit"}</strong>
              <small>{[a.customer?.name, address].filter(Boolean).join(" · ")}</small>
            </span>
            <ChevronRight />
          </Link>
          <div>
            {/^[+]?\d{7,15}$/.test(phone) && <a href={"tel:" + phone} aria-label={"Call " + name}><Phone />Call</a>}
            {address && <a href={"https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address)} target="_blank" rel="noopener noreferrer" aria-label={"Directions to " + address}><Navigation />Directions</a>}
          </div>
        </section>;
      })}
      {!visible.length && <p role="status">{todayOnly ? "No appointments today." : "No appointments in the next seven days."}</p>}
    </div>
  </div>;
}
