// My own small script. The design kit (assets/) runs the menu, hovers and the photo effect.

// ===== 1. Live clock in Addis Ababa (the small card on my photo) =====
const clock = document.getElementById("clock");
if (clock) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Addis_Ababa",
    hour: "2-digit",
    minute: "2-digit",
  });
  const tick = () => { clock.textContent = fmt.format(new Date()); };
  tick();
  setInterval(tick, 10000);
}

// ===== 2. This year in the footer =====
const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
