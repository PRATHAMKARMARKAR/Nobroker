import React, { useEffect, useMemo, useRef, useState } from "react";

const API_BASE = import.meta.env.PROD
  ? "https://nobroker-z6k0.onrender.com/api/v1"
  : "/api/v1";
const propertyImages = [
  "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=900&q=82",
  "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=82",
];

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

async function apiRequest(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The server returned an unreadable response.");
  }
  if (!response.ok) {
    throw new Error(payload.message || `Request failed (${response.status}).`);
  }
  return payload;
}

function Modal({ open, onClose, className = "", children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={`modal ${className}`}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

function PropertyCard({ property, index, onOpen }) {
  const [saved, setSaved] = useState(false);
  const image = property.imageUrl || property.image || propertyImages[index % propertyImages.length];
  const name = property.name || property.apartment_type || "Rental home";
  const furnishing = (property.furnishing || "unfurnished").replace("-", " ");

  return (
    <article
      className="property-card"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="property-image">
        <img
          src={image}
          alt={name}
          loading="lazy"
          onError={(event) => {
            event.currentTarget.onerror = null;
            event.currentTarget.src = propertyImages[0];
          }}
        />
        <span className="image-tag">Direct from owner</span>
        <button
          className={`heart-button${saved ? " saved" : ""}`}
          type="button"
          aria-label={saved ? `Unsave ${name}` : `Save ${name}`}
          onClick={(event) => {
            event.stopPropagation();
            setSaved((value) => !value);
          }}
        >
          {saved ? "♥" : "♡"}
        </button>
      </div>
      <div className="property-info">
        <div className="property-title-row">
          <h3 className="property-title">{name}</h3>
          <div className="property-price">
            {formatCurrency(property.rent)}
            <small>per month</small>
          </div>
        </div>
        <p className="property-location">⌖ &nbsp;{property.location || "Location not listed"}</p>
        <div className="property-meta">
          {property.apartment_type && <span><b>⌂</b>{property.apartment_type}</span>}
          {property.bathroom && <span><b>◌</b>{property.bathroom} bath</span>}
          <span><b>✧</b>{furnishing}</span>
          <span className="property-owner">No brokerage</span>
        </div>
      </div>
    </article>
  );
}

function App() {
  const [properties, setProperties] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filters, setFilters] = useState({});
  const [furnishing, setFurnishing] = useState("");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem("roomiAdminToken"));
  const [userToken, setUserToken] = useState(() => sessionStorage.getItem("roomiUserToken"));
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("roomiUser") || "null");
    } catch {
      return null;
    }
  });
  const [adminOpen, setAdminOpen] = useState(false);
  const [setupMode, setSetupMode] = useState(false);
  const [userAuthOpen, setUserAuthOpen] = useState(false);
  const [userAuthMode, setUserAuthMode] = useState("login");
  const [propertyOpen, setPropertyOpen] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [contactEditOpen, setContactEditOpen] = useState(false);
  const [contactEditProperty, setContactEditProperty] = useState(null);
  const [pendingContactPropertyId, setPendingContactPropertyId] = useState(null);
  const [toast, setToast] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!sessionStorage.getItem("roomiUserToken")) return;

    apiRequest("/users/auth/refresh", { method: "POST" })
      .then((response) => {
        const { accessToken, user } = response.data;
        sessionStorage.setItem("roomiUserToken", accessToken);
        sessionStorage.setItem("roomiUser", JSON.stringify(user));
        setUserToken(accessToken);
        setCurrentUser(user);
      })
      .catch(() => {
        sessionStorage.removeItem("roomiUserToken");
        sessionStorage.removeItem("roomiUser");
        setUserToken(null);
        setCurrentUser(null);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "9" });
    if (filters.location) params.set("search", filters.location);
    if (filters.minRent !== undefined) params.set("minRent", String(filters.minRent));
    if (filters.maxRent !== undefined) params.set("maxRent", String(filters.maxRent));

    setLoading(true);
    setLoadError("");
    apiRequest(`/properties?${params}`, { signal: controller.signal })
      .then((response) => {
        const data = response.data || {};
        const results = Array.isArray(data.properties) ? data.properties : [];
        setProperties((current) => page === 1 ? results : [...current, ...results]);
        setTotal(data.pagination?.total ?? results.length);
        setTotalPages(data.pagination?.pages ?? 1);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setLoadError(error.message);
        if (page === 1) setProperties([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, filters, refresh]);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const visibleProperties = useMemo(() => {
    let result = properties.filter((property) => {
      const matchesType = !filters.type
        || (property.apartment_type || "").toLowerCase().includes(filters.type.toLowerCase());
      const matchesFurnishing = !furnishing || property.furnishing === furnishing;
      return matchesType && matchesFurnishing;
    });
    if (sort === "rent-low") result = [...result].sort((a, b) => a.rent - b.rent);
    if (sort === "rent-high") result = [...result].sort((a, b) => b.rent - a.rent);
    return result;
  }, [properties, filters.type, furnishing, sort]);

  function showToast(message) {
    setToast(message);
  }

  function openAdminDialog() {
    setSetupMode(false);
    setAdminOpen(true);
  }

  async function openProperty(property) {
    setSelectedProperty(property);
    if (!userToken || !property._id) return;

    try {
      const response = await apiRequest(`/properties/${property._id}`, { token: userToken });
      setSelectedProperty(response.data);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function handleUserAuthSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const isRegistering = userAuthMode === "register";
    const body = isRegistering
      ? {
          fullName: formData.get("fullName"),
          username: formData.get("username"),
          email: formData.get("email"),
          password: formData.get("password"),
        }
      : {
          identifier: formData.get("identifier"),
          password: formData.get("password"),
        };

    try {
      const response = await apiRequest(
        isRegistering ? "/users/auth/register" : "/users/auth/login",
        { method: "POST", body: JSON.stringify(body) },
      );
      const { accessToken, user } = response.data;
      sessionStorage.setItem("roomiUserToken", accessToken);
      sessionStorage.setItem("roomiUser", JSON.stringify(user));
      setUserToken(accessToken);
      setCurrentUser(user);
      setUserAuthOpen(false);
      form.reset();
      showToast(isRegistering ? "Welcome! Your account is ready." : "You're signed in.");

      if (pendingContactPropertyId) {
        const detail = await apiRequest(`/properties/${pendingContactPropertyId}`, { token: accessToken });
        setSelectedProperty(detail.data);
        setPendingContactPropertyId(null);
      }
    } catch (error) {
      form.querySelector("#user-auth-error").textContent = error.message;
    }
  }

  async function signOutUser() {
    try {
      await apiRequest("/users/auth/logout", { method: "POST" });
    } catch (error) {
      showToast(error.message);
    } finally {
      sessionStorage.removeItem("roomiUserToken");
      sessionStorage.removeItem("roomiUser");
      setUserToken(null);
      setCurrentUser(null);
      showToast("You have signed out.");
    }
  }

  function showUserLoginForContact(property) {
    setPendingContactPropertyId(property._id);
    setSelectedProperty(null);
    setUserAuthMode("login");
    setUserAuthOpen(true);
  }

  function handleSearch(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selectedRent = String(formData.get("rent") || "");
    const [minRent, maxRent] = selectedRent
      ? selectedRent.split("-").map((value) => value === "" ? undefined : Number(value))
      : [];
    setPage(1);
    setFilters({
      location: String(formData.get("location") || "").trim(),
      minRent,
      maxRent,
      type: String(formData.get("type") || ""),
    });
    document.querySelector("#homes")?.scrollIntoView({ behavior: "smooth" });
  }

  async function handleAdminSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const credentials = {
      username: formData.get("username"),
      password: formData.get("password"),
    };
    try {
      if (setupMode) {
        await apiRequest("/admin/auth/setup", {
          method: "POST",
          headers: { "x-admin-setup-key": formData.get("setupKey") },
          body: JSON.stringify(credentials),
        });
      }
      const response = await apiRequest("/admin/auth/login", {
        method: "POST",
        body: JSON.stringify(credentials),
      });
      const token = response.data.accessToken;
      sessionStorage.setItem("roomiAdminToken", token);
      setAdminToken(token);
      setAdminOpen(false);
      form.reset();
      showToast(setupMode
        ? "Admin account created. You're ready to list a home."
        : "You're signed in. Your home is ready to list.");
    } catch (error) {
      form.querySelector("#admin-error").textContent = error.message;
    }
  }

  async function handlePropertySubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const property = {
      name: formData.get("name"),
      location: formData.get("location"),
      contactPhone: formData.get("contactPhone"),
      rent: Number(formData.get("rent")),
      deposit: Number(formData.get("deposit") || 0),
      apartment_type: formData.get("apartment_type"),
      furnishing: formData.get("furnishing"),
      bathroom: formData.get("bathroom") ? Number(formData.get("bathroom")) : undefined,
      parking: formData.get("parking"),
      preferred_tenant: formData.get("preferred_tenant"),
      gate_security: formData.has("gate_security"),
    };
    Object.keys(property).forEach((key) => {
      if (property[key] === "" || property[key] === undefined) delete property[key];
    });
    try {
      await apiRequest("/properties", {
        method: "POST",
        token: adminToken,
        body: JSON.stringify(property),
      });
      setPropertyOpen(false);
      form.reset();
      setPage(1);
      setRefresh((value) => value + 1);
      showToast("Your property is live. Here's to a happy match!");
      document.querySelector("#homes")?.scrollIntoView({ behavior: "smooth" });
    } catch (error) {
      form.querySelector("#property-error").textContent = error.message;
    }
  }

  async function handleContactUpdate(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const contactPhone = new FormData(form).get("contactPhone");
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;

    try {
      const response = await apiRequest(
        `/properties/${contactEditProperty._id}/contact`,
        {
          method: "PATCH",
          token: adminToken,
          body: JSON.stringify({ contactPhone }),
        },
      );
      setSelectedProperty(response.data);
      setContactEditOpen(false);
      setContactEditProperty(null);
      showToast("Property contact number updated.");
    } catch (error) {
      form.querySelector("#contact-edit-error").textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function signOut() {
    sessionStorage.removeItem("roomiAdminToken");
    setAdminToken(null);
    showToast("You have signed out.");
  }

  const sortedHomesLabel = total === 1 ? "home to explore" : "homes to explore";

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Roomi home"><span className="brand-mark">r</span>roomi<span className="brand-dot">.</span></a>
        <nav className={`main-nav${mobileMenuOpen ? " open" : ""}`} aria-label="Main navigation">
          <a className="nav-link active" href="#homes" onClick={() => setMobileMenuOpen(false)}>Find a home</a>
          <a className="nav-link" href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>How it works</a>
        </nav>
        <div className="top-actions">
          {adminToken && <span className="admin-status">Admin mode</span>}
          {userToken
            ? <><span className="user-greeting">Hi, {currentUser?.fullName?.split(" ")[0] || "there"}</span><button className="button button-quiet" type="button" onClick={signOutUser}>Sign out</button></>
            : <button className="button button-quiet" type="button" onClick={() => { setUserAuthMode("login"); setUserAuthOpen(true); }}>User login</button>}
          <button className="button button-quiet admin-login-button" type="button" onClick={adminToken ? signOut : openAdminDialog}>{adminToken ? "Admin sign out" : "Admin login"}</button>
          {adminToken && <button className="button button-dark" type="button" onClick={() => setPropertyOpen(true)}>＋ Add property</button>}
        </div>
        <button className="mobile-menu" type="button" aria-label="Open menu" aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((value) => !value)}>☰</button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-content">
            <div className="eyebrow"><span className="eyebrow-line" />A better way to find home</div>
            <h1>Find a place<br />that feels like <span>you.</span></h1>
            <p className="hero-copy">Good homes, good people. Discover rental homes directly from owners, with no brokerage in the way.</p>
            <div className="hero-proof"><span className="proof-avatars"><i>R</i><i>A</i><i>M</i></span><span>Loved by renters finding their next chapter</span></div>
          </div>
          <div className="hero-art" aria-label="Illustration of a welcoming home">
            <div className="art-sun" /><div className="art-cloud cloud-one" /><div className="art-cloud cloud-two" />
            <div className="art-ground" />
            <div className="art-house">
              <div className="roof" /><div className="house-body"><div className="house-window window-one" /><div className="house-door" /><div className="house-window window-two" /></div>
              <div className="house-awning" /><div className="plant plant-one">✿</div><div className="plant plant-two">✿</div>
            </div>
            <div className="art-note"><span className="note-icon">⌂</span><span><b>Your next home</b><small>is closer than you think</small></span><span className="note-spark">✦</span></div>
            <span className="art-star star-one">✳</span><span className="art-star star-two">✦</span>
          </div>
          <div className="hero-side-note">A little more<br />room to be you <span>↗</span></div>
        </section>

        <section className="search-wrap" aria-label="Search rental properties">
          <form className="search-panel" onSubmit={handleSearch}>
            <label className="search-field location-field">
              <span className="field-icon">⌖</span>
              <span className="field-copy"><span className="field-label">Where or what</span><input name="location" type="search" placeholder="Area, city or property name" /></span>
            </label>
            <label className="search-field">
              <span className="field-copy"><span className="field-label">Monthly rent</span><select name="rent" defaultValue=""><option value="">Any budget</option><option value="0-15000">Under ₹15,000</option><option value="15000-30000">₹15,000 – ₹30,000</option><option value="30000-50000">₹30,000 – ₹50,000</option><option value="50000-">₹50,000+</option></select></span>
            </label>
            <label className="search-field type-field">
              <span className="field-copy"><span className="field-label">Home type</span><select name="type" defaultValue=""><option value="">Any type</option><option value="1BHK">1 BHK</option><option value="2BHK">2 BHK</option><option value="3BHK">3 BHK</option><option value="Studio">Studio</option></select></span>
            </label>
            <button className="button button-primary search-button" type="submit"><span>⌕</span> Find homes</button>
          </form>
          <div className="search-caption"><span className="caption-dot" />No brokerage. No surprises. Just the right place.</div>
        </section>

        <section className="homes-section" id="homes">
          <div className="section-heading">
            <div><div className="eyebrow section-eyebrow">A good place to start</div><h2>Homes with a little <span>more heart.</span></h2><p className="section-copy">Spaces picked for the life you want to live.</p></div>
            <div className="results-tools">
              <span>{loading && !properties.length ? "Finding homes…" : `${filters.type || furnishing ? visibleProperties.length : total} ${sortedHomesLabel}`}</span>
              <label className="sort-label">Sort by <select value={sort} onChange={(event) => setSort(event.target.value)}><option value="newest">Recommended</option><option value="rent-low">Rent: low to high</option><option value="rent-high">Rent: high to low</option></select></label>
            </div>
          </div>
          <div className="quick-filters" aria-label="Quick filters">
            {[
              ["", "All homes"],
              ["furnished", "Furnished"],
              ["semi-furnished", "Semi-furnished"],
              ["unfurnished", "Unfurnished"],
            ].map(([value, label]) => (
              <button
                className={`filter-chip${furnishing === value ? " selected" : ""}`}
                key={value || "all"}
                type="button"
                onClick={() => { setPage(1); setFurnishing(value); }}
              >
                {label}{!value && <span>↗</span>}
              </button>
            ))}
          </div>
          <div className="property-grid" aria-live="polite" aria-busy={loading}>
            {visibleProperties.map((property, index) => (
              <PropertyCard
                key={property._id || `${property.name}-${index}`}
                property={property}
                index={index}
                onOpen={() => openProperty(property)}
              />
            ))}
            {!loading && loadError && !properties.length && (
              <div className="empty-state"><div className="empty-icon">⌂</div><h3>We couldn't load homes</h3><p>{loadError}</p></div>
            )}
            {!loading && !loadError && !visibleProperties.length && (
              <div className="empty-state"><div className="empty-icon">⌂</div><h3>No homes found just yet</h3><p>Try adjusting your filters, or check back soon for new listings.</p></div>
            )}
          </div>
          <div className="load-more-wrap">
            {page < totalPages && <button className="button button-outline" type="button" disabled={loading} onClick={() => setPage((value) => value + 1)}>Show more homes <span>↓</span></button>}
          </div>
        </section>

        <section className="owner-banner" id="how-it-works">
          <div className="owner-decoration">✳</div>
          <div><div className="eyebrow owner-eyebrow">For the people with a place</div><h2>Your home could be<br />someone's <span>happy place.</span></h2><p>Meet thoughtful renters and list your property directly. Simple, personal, and always on your terms.</p><button className="owner-cta" type="button" onClick={() => adminToken ? setPropertyOpen(true) : openAdminDialog()}>{adminToken ? "Add another property" : "List your property"} <span>↗</span></button></div>
          <div className="owner-illustration"><div className="owner-sun" /><div className="owner-building"><div className="building-roof" /><div className="building-body"><i /><i /><i /><i /><b /></div></div><div className="owner-leaf leaf-a">✦</div><div className="owner-leaf leaf-b">✳</div></div>
          <span className="banner-footnote">A good match starts<br />with a good listing.</span>
        </section>
      </main>

      <footer className="footer"><a className="brand footer-brand" href="/"><span className="brand-mark">r</span>roomi<span className="brand-dot">.</span></a><span>Find a place. Make it yours.</span><span>Made for finding home <b>♥</b></span></footer>

      <Modal open={adminOpen} onClose={() => setAdminOpen(false)}>
        <form className="modal-card" onSubmit={handleAdminSubmit}>
          <button className="modal-close" type="button" onClick={() => setAdminOpen(false)} aria-label="Close">×</button>
          <div className="modal-kicker">Owner access</div>
          <h2>{setupMode ? "Set up your admin." : "Welcome back."}</h2>
          <p className="modal-intro">{setupMode ? "Create the first admin account for this property site." : "Sign in to manage your property listings."}</p>
          <label className="form-label">Username<input name="username" type="text" autoComplete="username" required minLength={3} /></label>
          <label className="form-label">Password<input name="password" type="password" autoComplete={setupMode ? "new-password" : "current-password"} required minLength={8} /></label>
          {setupMode && <label className="form-label">Admin setup key<input name="setupKey" type="password" autoComplete="off" required /></label>}
          <div className="form-error" id="admin-error" role="alert" />
          <button className="button button-primary modal-submit" type="submit">{setupMode ? "Create admin account" : "Sign in to your account"} <span>↗</span></button>
          <p className="setup-note">
            {setupMode ? "Already set up? " : "First time here? "}
            <button className="mode-toggle" type="button" onClick={() => setSetupMode((value) => !value)}>{setupMode ? "Sign in instead" : "Create the first admin"}</button>
          </p>
        </form>
      </Modal>

      <Modal open={userAuthOpen} onClose={() => setUserAuthOpen(false)}>
        <form className="modal-card" onSubmit={handleUserAuthSubmit}>
          <button className="modal-close" type="button" onClick={() => setUserAuthOpen(false)} aria-label="Close">×</button>
          <div className="modal-kicker">Your next chapter</div>
          <h2>{userAuthMode === "register" ? "Join Roomi." : "Welcome home."}</h2>
          <p className="modal-intro">{userAuthMode === "register" ? "Create an account to connect with property owners." : "Sign in to see owner contact details and find your home."}</p>
          {userAuthMode === "register" ? (
            <>
              <label className="form-label">Full name<input name="fullName" autoComplete="name" required minLength={2} maxLength={80} /></label>
              <label className="form-label">Username<input name="username" autoComplete="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]+" /></label>
              <label className="form-label">Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
            </>
          ) : (
            <label className="form-label">Username or email<input name="identifier" autoComplete="username" required /></label>
          )}
          <label className="form-label">Password<input name="password" type="password" autoComplete={userAuthMode === "register" ? "new-password" : "current-password"} required minLength={8} /></label>
          <div className="form-error" id="user-auth-error" role="alert" />
          <button className="button button-primary modal-submit" type="submit">{userAuthMode === "register" ? "Create account" : "Sign in"} <span>↗</span></button>
          <p className="setup-note">
            {userAuthMode === "register" ? "Already have an account? " : "New to Roomi? "}
            <button className="mode-toggle" type="button" onClick={() => setUserAuthMode((mode) => mode === "register" ? "login" : "register")}>{userAuthMode === "register" ? "Sign in" : "Create an account"}</button>
          </p>
        </form>
      </Modal>

      <Modal open={propertyOpen} onClose={() => setPropertyOpen(false)}>
        <form className="modal-card property-form" onSubmit={handlePropertySubmit}>
          <button className="modal-close" type="button" onClick={() => setPropertyOpen(false)} aria-label="Close">×</button>
          <div className="modal-kicker">A new beginning</div><h2>List your home.</h2><p className="modal-intro">Tell renters what makes this place special.</p>
          <div className="form-grid">
            <label className="form-label full-span">Property name<input name="name" placeholder="Sunny 2 BHK near the park" required maxLength={120} /></label>
            <label className="form-label full-span">Location<input name="location" placeholder="Neighbourhood, city" required maxLength={160} /></label>
            <label className="form-label full-span">Contact phone<input name="contactPhone" type="tel" placeholder="+91 98765 43210" autoComplete="tel" required pattern="[+()0-9. -]{7,24}" /></label>
            <label className="form-label">Monthly rent (₹)<input name="rent" type="number" min="0" step="1" placeholder="25000" required /></label>
            <label className="form-label">Deposit (₹)<input name="deposit" type="number" min="0" step="1" placeholder="50000" defaultValue="0" /></label>
            <label className="form-label">Home type<input name="apartment_type" placeholder="2BHK" /></label>
            <label className="form-label">Furnishing<select name="furnishing" defaultValue="unfurnished"><option value="unfurnished">Unfurnished</option><option value="semi-furnished">Semi-furnished</option><option value="furnished">Furnished</option></select></label>
            <label className="form-label">Bathrooms<input name="bathroom" type="number" min="0" step="1" placeholder="2" /></label>
            <label className="form-label">Parking<select name="parking" defaultValue=""><option value="">Not specified</option><option>None</option><option>Bike</option><option>Car</option><option>Both</option></select></label>
            <label className="form-label full-span">Preferred tenant<input name="preferred_tenant" placeholder="Family, professionals, anyone…" /></label>
            <label className="check-label full-span"><input name="gate_security" type="checkbox" /> Gated community with security</label>
          </div>
          <div className="form-error" id="property-error" role="alert" />
          <button className="button button-primary modal-submit" type="submit">Publish property <span>↗</span></button>
        </form>
      </Modal>

      <Modal open={contactEditOpen} onClose={() => setContactEditOpen(false)}>
        <form className="modal-card" onSubmit={handleContactUpdate}>
          <button className="modal-close" type="button" onClick={() => setContactEditOpen(false)} aria-label="Close">×</button>
          <div className="modal-kicker">Listing details</div>
          <h2>Add contact number.</h2>
          <p className="modal-intro">Renter accounts can see this number on the property detail page.</p>
          <label className="form-label">Owner phone number<input name="contactPhone" type="tel" placeholder="+91 98765 43210" autoComplete="tel" required pattern="[+()0-9. -]{7,24}" defaultValue={contactEditProperty?.contactPhone || ""} /></label>
          <div className="form-error" id="contact-edit-error" role="alert" />
          <button className="button button-primary modal-submit" type="submit">Save contact number <span>↗</span></button>
        </form>
      </Modal>

      <Modal open={Boolean(selectedProperty)} onClose={() => setSelectedProperty(null)} className="detail-modal">
        {selectedProperty && (
          <div className="modal-card detail-card">
            <button className="modal-close" type="button" onClick={() => setSelectedProperty(null)} aria-label="Close">×</button>
            <img className="detail-image" src={selectedProperty.imageUrl || selectedProperty.image || propertyImages[0]} alt={selectedProperty.name || "Rental home"} />
            <div className="property-price">{formatCurrency(selectedProperty.rent)}<small>per month · Deposit {formatCurrency(selectedProperty.deposit)}</small></div>
            <h2 className="property-title">{selectedProperty.name || "Rental home"}</h2>
            <p className="property-location">⌖ &nbsp;{selectedProperty.location || "Location not listed"}</p>
            <div className="property-meta">
              {selectedProperty.apartment_type && <span>⌂ {selectedProperty.apartment_type}</span>}
              {selectedProperty.bathroom && <span>◌ {selectedProperty.bathroom} bathrooms</span>}
              {selectedProperty.furnishing && <span>✧ {selectedProperty.furnishing.replace("-", " ")}</span>}
              {selectedProperty.parking && <span>P {selectedProperty.parking} parking</span>}
              {selectedProperty.water_supply && <span>◉ {selectedProperty.water_supply} water</span>}
              {selectedProperty.gate_security && <span>✓ Gated security</span>}
            </div>
            <p className="detail-description">A home listed directly by its owner. Connect with the owner to learn more and arrange a visit — no brokerage in the way.</p>
            {selectedProperty.contactPhone
              ? <a className="contact-owner button button-primary" href={`tel:${selectedProperty.contactPhone.replace(/[^\d+]/g, "")}`}>Call owner <span>{selectedProperty.contactPhone}</span></a>
              : adminToken
                ? <div className="contact-prompt"><span>No contact number has been added.</span><button className="button button-primary" type="button" onClick={() => { setContactEditProperty(selectedProperty); setContactEditOpen(true); }}>Add contact number</button></div>
                : userToken
                  ? <div className="contact-prompt"><span>The owner hasn’t provided a contact number yet.</span></div>
                  : <div className="contact-prompt"><span>Sign in to see owner contact details.</span><button className="button button-primary" type="button" onClick={() => showUserLoginForContact(selectedProperty)}>Sign in</button></div>}
          </div>
        )}
      </Modal>
      <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

export default App;
