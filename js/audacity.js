const API = "http://localhost:3000/api/public/business/audacity"; // change once for production
let workshops = [];
let couplesExpanded = false;
let booking = null;
let query = "";
const HOME_LIMIT = 8;
// the homepage has the "See all" link; the dedicated page doesn't
const IS_HOME = Boolean(document.getElementById("showAll"));

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

async function loadWorkshopsFromTanzeem() {
  document.getElementById("workshopGrid").innerHTML = Array(4)
    .fill(
      `<div class="workshop-card skeleton"><div class="sk-line w60"></div><div class="sk-line w30"></div></div>`,
    )
    .join("");
  try {
    const response = await fetch(
      API,
    );

    if (!response.ok) {
      throw new Error("Failed to load Audacity data");
    }

    const data = await response.json();

    workshops = data.services.map((service) => ({
      id: String(service.id),
      name: service.name,
      price: Number(service.price),
      desc: service.description ?? "",
      duration: service.duration_minutes,
      bookingType: service.booking_type,
      maxParticipants: Number(service.max_participants ?? 1),
      // image is optional: use whatever field your API returns, else a tile
      img: service.image_url || service.imageUrl || "",
    }));

    renderWorkshops();
    renderCouples();
  } catch (error) {
    console.error(error);

    document.getElementById("workshopGrid").innerHTML = `
      <div class="empty-note">
        Workshops could not be loaded right now.
      </div>
    `;
  }
}

function fmtDuration(min) {
  min = Number(min);
  if (!min) return "";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} ${h === 1 ? "hr" : "hrs"}`;
}

function workshopCard(w, i = 0) {
  const chips = [];
  if (w.duration) chips.push(`◷ ${fmtDuration(w.duration)}`);
  if (w.bookingType === "GROUP" && w.maxParticipants > 1)
    chips.push(`Up to ${w.maxParticipants} people`);

  return `
    <article class="workshop-card reveal ${w.img ? "" : "no-media"}" style="--i:${i % 8}">
      <div class="card-media">
        ${
          w.img
            ? `<img loading="lazy" src="${esc(w.img)}" alt="${esc(w.name)}"
                 onerror="this.closest('.workshop-card').classList.add('no-media')">`
            : ""
        }
      </div>
      <div class="card-body">
        <h3>${esc(w.name)}</h3>
        ${w.desc ? `<p>${esc(w.desc)}</p>` : ""}
        ${chips.length ? `<div class="chips">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join("")}</div>` : ""}
        <div class="card-bottom">
          <div class="price">$${w.price} <small>/ person</small></div>
          <button class="text-link" onclick="openBooking('workshop','${w.id}')">Book now ↗</button>
        </div>
      </div>
    </article>`;
}

function renderWorkshops() {
  const q = query.trim().toLowerCase();
  let list = workshops.filter((w) =>
    (w.name + " " + w.desc).toLowerCase().includes(q),
  );
  if (IS_HOME) list = list.slice(0, HOME_LIMIT);

  const countEl = document.getElementById("resultCount");
  if (countEl)
    countEl.textContent = `${list.length} ${list.length === 1 ? "workshop" : "workshops"}`;

  document.getElementById("workshopGrid").innerHTML = list.length
    ? list.map((w, i) => workshopCard(w, i)).join("")
    : `<div class="empty-state">No workshops match your search.</div>`;
  observeCards();

  if (IS_HOME) {
    const b = document.getElementById("showAll");
    b.textContent = `See all ${workshops.length} workshops →`;
  }
}

const searchEl = document.getElementById("search");
if (searchEl) {
  searchEl.addEventListener("input", () => {
    query = searchEl.value;
    renderWorkshops();
  });
}

// Couples: any service that allows 2+ guests, booked automatically for two.
const COUPLE_LIMIT = 4;

function coupleServices() {
  return workshops.filter(
    (w) => w.bookingType === "GROUP" && w.maxParticipants >= 2,
  );
}

function renderCouples() {
  const section = document.getElementById("couples");
  const list = document.getElementById("coupleList");
  if (!section || !list) return;

  const all = coupleServices();
  // no service can take two guests: hide the section and its links
  section.style.display = all.length ? "" : "none";
  document
    .querySelectorAll('a[href="#couples"]')
    .forEach((a) => (a.style.display = all.length ? "" : "none"));
  if (!all.length) return;

  const shown = couplesExpanded ? all : all.slice(0, COUPLE_LIMIT);
  list.innerHTML = shown
    .map(
      (w) => `
      <button type="button" class="couple-option" onclick="openBooking('couple','${w.id}')">
        <span class="co-name">${esc(w.name)}</span>
        <span class="co-price">$${w.price * 2} <small>for two</small>
          <span class="co-arrow">↗</span></span>
      </button>`,
    )
    .join("");

  const more = document.getElementById("coupleMore");
  if (more) {
    more.hidden = all.length <= COUPLE_LIMIT;
    more.textContent = couplesExpanded
      ? "Show fewer ↑"
      : `Show all ${all.length} options ↓`;
  }
}

document.getElementById("coupleMore")?.addEventListener("click", () => {
  couplesExpanded = !couplesExpanded;
  renderCouples();
});

function openBooking(type, id = null) {
  booking = {
    staffId: null,
    slots: [],
    type,
    id,
    step: 1,
    workshop: id && (type === "workshop" || type === "couple") ? id : null,
    date: "",
    time: "",
    startAt: "",
    quantity: type === "couple" ? 2 : 1,
    name: "",
    phone: "",
    email: "",
    notes: "",
    questions: [],
    questionVersion: undefined,
    answers: {},
    questionsReady: false,
    submitting: false,
  };
  document.getElementById("modalBackdrop").classList.add("open");
  document.body.style.overflow = "hidden";
  renderBooking();
}
function closeBooking() {
  if (booking?.submitting) return;
  document.getElementById("modalBackdrop").classList.remove("open");
  document.body.style.overflow = "";
  booking = null;
}
function bTitle() {
  return workshops.find((w) => w.id === booking.workshop).name;
}
function money() {
  return (
    workshops.find((w) => w.id === booking.workshop).price * booking.quantity
  );
}
function safeVal(id) {
  const el = document.getElementById(id);
  return el ? el.value : "";
}
async function loadRealSlots() {
  if (!booking.workshop || !booking.date) {
    return;
  }

  const active = booking;
  const date = active.date;
  active.questionsReady = false;
  try {
    const staffResponse = await fetch(
      `${API}?serviceId=${booking.workshop}`,
    );

    if (!staffResponse.ok) {
      throw new Error("Could not load staff");
    }

    const businessData = await staffResponse.json();
    if (booking !== active || active.date !== date) return;
    if (active.questionVersion !== businessData.bookingQuestionsVersion) active.answers = {};
    active.questions = businessData.bookingQuestions ?? [];
    active.questionVersion = businessData.bookingQuestionsVersion;
    active.questionsReady = true;

    if (!businessData.staff || businessData.staff.length === 0) {
      booking.slots = [];
      renderBooking();
      return;
    }

    const staff = businessData.staff[0];

    booking.staffId = staff.id;

    const slotsResponse = await fetch(
      `${API}/slots?date=${booking.date}&staffId=${staff.id}&serviceId=${booking.workshop}`,
    );

    if (!slotsResponse.ok) {
      throw new Error("Could not load available slots");
    }

    const slotsData = await slotsResponse.json();
    if (booking !== active || active.date !== date) return;

    booking.slots = slotsData.slots ?? [];

    renderBooking();
  } catch (error) {
    console.error("LOAD SLOTS ERROR:", error);
    if (booking !== active || active.date !== date) return;
    active.questionsReady = false;
    booking.slots = [];
    renderBooking();
  }
}
function selectedWorkshop() {
  return workshops.find((w) => w.id === booking.workshop);
}
function bookingQuestionsHTML(b) {
  if (!b.questions.length) return "";
  return '<h3>Preferences for your visit</h3>' + b.questions.map((q) => {
    const id = 'booking-q-' + q.id;
    const label = esc(q.label) + (q.required ? ' *' : ' (optional)');
    const value = b.answers[q.id];
    let control = '';
    if (q.type === 'SHORT_TEXT') {
      control = '<input id="' + esc(id) + '" maxlength="250" value="' + esc(value ?? '') + '">';
    } else if (q.type === 'LONG_TEXT') {
      control = '<textarea id="' + esc(id) + '" maxlength="2000" rows="3">' + esc(value ?? '') + '</textarea>';
    } else if (q.type === 'MULTI_CHOICE') {
      return '<fieldset class="field" style="border:0;padding:0;min-width:0"><legend>' + label + '</legend>' +
        q.options.map((option) => '<label style="display:flex;align-items:center;gap:10px;padding:7px 0"><input style="width:auto" type="checkbox" name="' +
          esc(id) + '" value="' + esc(option) + '"' +
          (Array.isArray(value) && value.includes(option) ? ' checked' : '') + '>' + esc(option) + '</label>').join('') + '</fieldset>';
    } else {
      const choices = q.type === 'YES_NO' ? ['yes','no'] : q.options;
      const selected = typeof value === 'boolean' ? (value ? 'yes' : 'no') : value;
      control = '<select id="' + esc(id) + '"><option value="">Select an answer</option>' +
        choices.map(option => '<option value="' + esc(option) + '"' + (selected === option ? ' selected' : '') + '>' +
          esc(q.type === 'YES_NO' ? (option === 'yes' ? 'Yes' : 'No') : option) + '</option>').join('') + '</select>';
    }
    return '<div class="field"><label for="' + esc(id) + '">' + label + '</label>' + control + '</div>';
  }).join('');
}

function collectBookingAnswers(b) {
  for (const q of b.questions) {
    const id = 'booking-q-' + q.id;
    if (q.type === 'MULTI_CHOICE') {
      b.answers[q.id] = Array.from(document.getElementsByName(id)).filter(el => el.checked).map(el => el.value);
    } else {
      const raw = safeVal(id);
      b.answers[q.id] = q.type === 'YES_NO' ? (raw === '' ? '' : raw === 'yes') : raw;
    }
  }
}

async function reloadBookingQuestions(b) {
  b.questionsReady = false;
  try {
    const response = await fetch(`${API}?serviceId=${b.workshop}`, {cache:'no-store'});
    if (!response.ok) throw new Error('Could not reload questions');
    const data = await response.json();
    if (booking !== b) return;
    b.questions = data.bookingQuestions ?? [];
    b.questionVersion = data.bookingQuestionsVersion;
    b.answers = {};
    b.questionsReady = true;
    renderBooking();
    alert('Booking questions have changed. Please review the updated form and submit again.');
  } catch {
    alert('Could not reload booking questions. Go back and choose the date again.');
  }
}

function renderBooking() {
  const b = booking;
  document.getElementById("modalTitle").textContent =
    b.step === 3
      ? "Your booking details"
      : b.step === 4
        ? "Request recorded"
        : bTitle();
  document.getElementById("modalEyebrow").textContent =
    b.type === "couple" ? "Creative date for two" : "Creative workshop";
  const c = document.getElementById("modalContent");
  if (b.step === 4) {
    c.innerHTML = `
    <div class="success">
      <div class="success-icon">✳</div>

      <h3>
        You're booked, ${esc(b.name.split(" ")[0] || "creative soul")}!
      </h3>

      <p>Your workshop reservation was created successfully.</p>

      <div class="summary" style="text-align:left">
        <div class="summary-line">
          <span>Experience</span>
          <strong>${esc(bTitle())}</strong>
        </div>

        <div class="summary-line">
          <span>Guests</span>
          <strong>${b.quantity} ${b.quantity === 1 ? "person" : "people"}</strong>
        </div>

        <div class="summary-line">
          <span>Date</span>
          <strong>${esc(b.date)}</strong>
        </div>

        <div class="summary-line">
          <span>Time</span>
          <strong>${esc(b.time)}</strong>
        </div>

        <div class="summary-line">
          <span>Total</span>
          <strong>$${money()}</strong>
        </div>

        <div class="summary-line">
          <span>Booking #</span>
          <strong>${booking.appointmentId}</strong>
        </div>
      </div>

      <button class="btn" onclick="closeBooking()">
        Back to the website
      </button>
    </div>
  `;

    return;
  }
  let bar = `<div class="booking-step">${[1, 2, 3].map((i) => `<span class="${i <= b.step ? "done" : ""}"></span>`).join("")}</div>`;
  if (b.step === 1) {
    let body = "";

    if (b.type === "couple") {
      booking.quantity = 2;

      body = `
        <p class="helper">
          A date for two: we book two places for you automatically. All
          materials, a glass of wine or juice, crackers and water are included
          for both of you.
        </p>

        <div class="field">
          <label>Guests</label>
          <input value="2 people (a date for two)" disabled>
        </div>
      `;
    } else if (b.type === "workshop") {
      const workshop = selectedWorkshop();

      if (!workshop) {
        body = `<p class="helper">Workshop could not be loaded.</p>`;
      } else if (workshop.bookingType === "GROUP") {
        const max = workshop.maxParticipants || 1;

        body = `
        <p class="helper">
          All materials, a glass of wine or juice, crackers and water are included.
        </p>

        <div class="field">
          <label for="qty">Number of guests</label>

          <select
            id="qty"
            onchange="booking.quantity=Number(this.value);renderBooking()"
          >
            ${Array.from({ length: max }, (_, i) => i + 1)
              .map(
                (n) => `
                  <option
                    value="${n}"
                    ${n === b.quantity ? "selected" : ""}
                  >
                    ${n} ${n === 1 ? "person" : "people"}
                  </option>
                `,
              )
              .join("")}
          </select>
        </div>

        <p class="helper">
          Maximum ${max} ${max === 1 ? "person" : "people"} for this workshop.
        </p>
      `;
      } else {
        booking.quantity = 1;

        body = `
        <p class="helper">
          All materials, a glass of wine or juice, crackers and water are included.
        </p>

        <div class="field">
          <label>Guests</label>
          <input value="1 person" disabled>
        </div>
      `;
      }
    }
    c.innerHTML =
      bar +
      body +
      summaryHTML() +
      `
      <div class="modal-actions">
        <button class="btn outline" onclick="closeBooking()">
          Cancel
        </button>

        <button class="btn" onclick="nextStep()">
          Continue →
        </button>
      </div>
    `;

    return;
  }
  if (b.step === 2) {
    c.innerHTML =
      bar +
      `
    <p class="helper">
      Choose a date and we'll show you the real available times.
    </p>

    <div class="field">
      <label for="date">Date</label>

      <input
        id="date"
        type="date"
        min="${new Date().toISOString().slice(0, 10)}"
        value="${esc(b.date)}"
        onchange="
          booking.date=this.value;
          booking.time='';
          booking.startAt='';
          booking.slots=[];
          loadRealSlots();
        "
      >
    </div>

    <div class="field">
      <label>Available time</label>

      ${
        !b.date
          ? `<p class="helper">Choose a date first.</p>`
          : b.slots.length === 0
            ? `<p class="helper">No available times for this date.</p>`
            : `
              <div class="choice-list">
                ${b.slots
                  .map(
                    (slot) => `
                      <button
                        type="button"
                        class="choice ${
                          b.time === slot.startTime ? "selected" : ""
                        }"
                        onclick="
                          booking.time='${slot.startTime}';
                          booking.startAt='${slot.startAt}';
                          renderBooking();
                        "
                      >
                        <strong>${slot.startTime}</strong>
                        <small>${slot.endTime}</small>
                      </button>
                    `,
                  )
                  .join("")}
              </div>
            `
      }
    </div>
  ` +
      summaryHTML() +
      `
    <div class="modal-actions">
      <button
        class="btn outline"
        onclick="booking.step=1;renderBooking()"
      >
        ← Back
      </button>

      <button class="btn" onclick="nextStep()">
        Continue →
      </button>
    </div>
  `;

    return;
  }
  if (b.step === 3) {
    c.innerHTML =
      bar +
      `<p class="helper">
  Almost there! Enter your details to confirm your workshop reservation.
</p><div class="form-grid"><div class="field"><label for="customerName">Full name *</label><input id="customerName" autocomplete="name" value="${esc(b.name)}" placeholder="Your name"></div><div class="field"><label for="customerPhone">WhatsApp / phone *</label><input id="customerPhone" type="tel" autocomplete="tel" value="${esc(b.phone)}" placeholder="+961 ..."></div></div><div class="field"><label for="customerEmail">Email (optional)</label><input id="customerEmail" type="email" autocomplete="email" value="${esc(b.email)}" placeholder="you@example.com"></div><div class="field"><label for="customerNotes">Anything we should know? (optional)</label><textarea id="customerNotes" placeholder="A special occasion, a request...">${esc(b.notes)}</textarea></div>` +
      bookingQuestionsHTML(b) +
      summaryHTML() +
      `<div class="modal-actions"><button class="btn outline" onclick="saveDetails();booking.step=2;renderBooking()">← Back</button><button id="confirmBookingButton" class="btn" onclick="nextStep()" ${b.questionsReady && !b.submitting ? "" : "disabled"}>Confirm booking →</button></div>`;
    return;
  }
}
function summaryHTML() {
  return `
    <div class="summary">
      <div class="summary-line">
        <span>Workshop</span>
        <strong>${esc(bTitle())}</strong>
      </div>

      <div class="summary-line">
        <span>Guests</span>
        <strong>
          ${booking.quantity}
          ${booking.quantity === 1 ? "person" : "people"}
        </strong>
      </div>

      <div class="summary-line">
        <span>Included</span>
        <strong>Materials + refreshments</strong>
      </div>

      <div class="summary-line summary-total">
        <span>Total</span>
        <strong>$${money()}</strong>
      </div>
    </div>
  `;
}
function saveDetails() {
  booking.name = safeVal("customerName").trim();
  booking.phone = safeVal("customerPhone").trim();
  booking.email = safeVal("customerEmail").trim();
  booking.notes = safeVal("customerNotes").trim();
  collectBookingAnswers(booking);
}

async function submitRealBooking() {
  if (!booking.staffId || !booking.startAt) {
    alert("Please select an available date and time.");
    return false;
  }

  const fullName = booking.name.trim();
  const parts = fullName.split(/\s+/);

  const firstName = parts[0];
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : null;

  try {
    const response = await fetch(
      `${API}/book`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          firstName,
          lastName,
          phone: booking.phone,
          email: booking.email || null,
          notes: booking.notes || null,
          staffId: booking.staffId,
          serviceId: Number(booking.workshop),
          startAt: booking.startAt,
          participantCount: booking.quantity,
          bookingQuestionsVersion: booking.questionVersion,
          bookingAnswers: booking.answers,
        }),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      if (data.code === "BOOKING_FORM_CHANGED") {
        await reloadBookingQuestions(booking);
        return false;
      }
      throw new Error(data.message || "Booking failed");
    }

    booking.appointmentId = data.appointmentId;
    booking.confirmedStartAt = data.startAt;
    booking.confirmedEndAt = data.endAt;

    return true;
  } catch (error) {
    console.error("BOOKING ERROR:", error);
    alert(error.message || "Could not complete booking.");
    return false;
  }
}

async function nextStep() {
  if (!booking || booking.submitting) return;
  if (booking.step === 1) {
    booking.step = 2;
  } else if (booking.step === 2) {
    if (!booking.date || !booking.time || !booking.questionsReady) {
      alert("Choose a date and time to continue.");
      return;
    }
    booking.step = 3;
  } else if (booking.step === 3) {
    saveDetails();

    if (!booking.name || !booking.phone) {
      alert("Please enter your name and phone number.");
      return;
    }

    if (!booking.questionsReady) {
      alert('Please reload the booking questions by choosing a date again.');
      return;
    }
    for (const q of booking.questions) {
      const answer = booking.answers[q.id];
      if (q.required && (answer == null || answer === '' ||
          (typeof answer === 'string' && !answer.trim()) ||
          (Array.isArray(answer) && !answer.length))) {
        alert('Please answer: ' + q.label);
        return;
      }
    }
    booking.submitting = true;
    document.querySelectorAll('#modalContent .modal-actions button').forEach(button => button.disabled = true);
    let success = false;
    try {
      success = await submitRealBooking();
    } finally {
      booking.submitting = false;
      document.querySelectorAll('#modalContent .modal-actions button').forEach(button => button.disabled = false);
      const confirm = document.getElementById('confirmBookingButton');
      if (confirm) confirm.disabled = !booking.questionsReady;
    }
    if (!success) return;

    booking.step = 4;
  }
  renderBooking();
}
document.getElementById("modalBackdrop")?.addEventListener("click", (e) => {
  if (e.target.id === "modalBackdrop") closeBooking();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && booking) closeBooking();
});
document
  .getElementById("mobileToggle")
  ?.addEventListener("click", () =>
    document.getElementById("mobileMenu")?.classList.toggle("open"),
  );
document
  .querySelectorAll(".mobile-menu a")
  .forEach((a) =>
    a.addEventListener("click", () =>
      document.getElementById("mobileMenu")?.classList.remove("open"),
    ),
  );
const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

function observeCards() {
  const cards = document.querySelectorAll(".workshop-card.reveal");
  if (!("IntersectionObserver" in window)) {
    cards.forEach((c) => c.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.12 },
  );
  cards.forEach((c) => io.observe(c));
}

const siteHeader = document.querySelector("header");
if (siteHeader) {
  const onScroll = () =>
    siteHeader.classList.toggle("scrolled", window.scrollY > 10);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

loadWorkshopsFromTanzeem();

