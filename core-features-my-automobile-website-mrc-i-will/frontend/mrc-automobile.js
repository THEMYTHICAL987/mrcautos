(function () {
    'use strict';

    document.body.classList.add('automotive-site');

    const makes = ['Wuling', 'XPeng', 'Maaextro', 'Zeekr', 'AION', 'iCar', 'FireFly'];
    const whatsappNumber = '8801311505748';
    const root = document.getElementById('automotiveApp');
    const state = {
        vehicles: [],
        favorites: new Set(readIds('mrc-favorites')),
        compare: new Set(readIds('mrc-compare')),
        recent: new Set(readIds('mrc-recent')),
        vehicleCache: new Map(),
        gallery: null,
        page: 1,
        total: 0,
        searchTimer: null
    };

    function readIds(key) {
        try {
            const value = JSON.parse(localStorage.getItem(key) || '[]');
            return Array.isArray(value) ? new Set(value.map(String)) : new Set();
        } catch (_error) {
            return new Set();
        }
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
    }

    function vehicleName(vehicle) {
        return [vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(' ');
    }

    function formatPrice(price) {
        if (typeof price !== 'number' || !Number.isFinite(price)) return 'Price on request';
        return `৳${new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(price)}`;
    }

    function formatAvailability(status) {
        return ({
            in_stock: 'In stock',
            reserved: 'Reserved',
            available_by_request: 'Available by request',
            sold: 'Sold'
        })[status] || 'Confirm availability';
    }

    function whatsappLink(message) {
        return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
    }

    function save(key, collection) {
        localStorage.setItem(`mrc-${key}`, JSON.stringify([...collection]));
    }

    function vehicleById(id) {
        return state.vehicleCache.get(String(id));
    }

    function render() {
        root.innerHTML = `
            <div class="mrc-announcement"><strong>A clearer way to find your next car.</strong> Multi-brand choice, clear details, and a real person to help.</div>
            <header class="mrc-header"><div class="mrc-wrap mrc-nav">
                <a class="mrc-brand" href="#" aria-label="MRC Auto home"><span class="mrc-brand-mark">M</span><span>MRC <span style="font-weight:500">AUTO</span></span></a>
                <nav class="mrc-links" id="mrcNavLinks" aria-label="Main navigation">
                    <a href="#inventory">Find a car</a><a href="#makes">Brands</a><a href="#after-sales">After-sales</a><a href="#track-order">Track order</a>
                </nav>
                <div class="mrc-actions">
                    <button class="mrc-icon-btn" id="mrcTheme" type="button" aria-label="Switch theme"><i class="fa-solid fa-moon"></i></button>
                    <button class="mrc-icon-btn" id="mrcFavorites" type="button" aria-label="Show saved vehicles"><i class="fa-regular fa-heart"></i><span class="mrc-count" id="mrcFavoriteCount">0</span></button>
                    <button class="mrc-icon-btn" id="mrcCompare" type="button" aria-label="Compare vehicles"><i class="fa-solid fa-scale-balanced"></i><span class="mrc-count" id="mrcCompareCount">0</span></button>
                    <a class="mrc-whatsapp-link" href="${whatsappLink('Hello MRC Auto, I would like help finding a vehicle.')}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i><span>WhatsApp us</span></a>
                    <button class="mrc-menu-btn" id="mrcMenu" type="button" aria-label="Open navigation"><i class="fa-solid fa-bars"></i></button>
                </div>
            </div></header>
            <section class="mrc-hero"><div class="mrc-hero-content">
                <div class="mrc-eyebrow">MRC Auto · Multi-brand vehicle specialists</div>
                <h1>Find the right car. Buy with confidence.</h1>
                <p>Explore vehicles across trusted brands, compare clear specifications and pricing, then speak directly with our team before you decide.</p>
                <div class="mrc-hero-actions"><a class="mrc-btn" href="#inventory">Explore vehicles <i class="fa-solid fa-arrow-right"></i></a><a class="mrc-btn mrc-btn-outline" href="${whatsappLink('Hello MRC Auto, I would like help finding a vehicle.')}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Talk to a specialist</a></div>
            </div></section>
            <div class="mrc-wrap">
                <form class="mrc-search-panel" id="mrcSearchForm">
                    <div class="mrc-search-row">
                        <input class="mrc-control" id="mrcSearch" type="search" autocomplete="off" placeholder="Search make, model, VIN or keyword" aria-label="Search vehicles">
                        <select class="mrc-control" id="mrcQuickMake" aria-label="Choose a make"><option value="">All makes</option>${makes.map(make => `<option>${escapeHtml(make)}</option>`).join('')}</select>
                        <button class="mrc-btn" type="submit"><i class="fa-solid fa-magnifying-glass"></i> Search cars</button>
                    </div>
                    <div class="mrc-suggestions" id="mrcSuggestions" hidden></div>
                </form>

                <section class="mrc-trust" id="trust" aria-label="The MRC buying experience">
                    <div class="mrc-trust-item"><i class="fa-solid fa-car-side"></i><div><strong>Multi-brand choice</strong><span>Compare vehicles in one place</span></div></div>
                    <div class="mrc-trust-item"><i class="fa-solid fa-file-circle-check"></i><div><strong>Details in the open</strong><span>Specs, price and status shown</span></div></div>
                    <div class="mrc-trust-item"><i class="fa-brands fa-whatsapp"></i><div><strong>Real conversations</strong><span>Ask questions before you decide</span></div></div>
                    <div class="mrc-trust-item"><i class="fa-solid fa-handshake-angle"></i><div><strong>Support beyond sale</strong><span>Clear next steps after purchase</span></div></div>
                </section>

                <section class="mrc-section" id="makes"><div class="mrc-section-head"><div><div class="mrc-eyebrow">Explore by make</div><h2>Brands worth a closer look</h2></div><p>More renowned makes are being added.</p></div>
                    <div class="mrc-brands">${makes.map(make => `<button class="mrc-brand-tile" type="button" data-make="${escapeHtml(make)}">${escapeHtml(make)}</button>`).join('')}<a class="mrc-brand-tile mrc-brand-help" href="${whatsappLink('Hello MRC Auto, please tell me which vehicle brands are currently available.')}" target="_blank" rel="noopener noreferrer">Looking for another brand? <span>Ask our team <i class="fa-solid fa-arrow-right"></i></span></a></div>
                </section>

                <section class="mrc-section" aria-labelledby="category-title"><div class="mrc-section-head"><div><div class="mrc-eyebrow">Shop your way</div><h2 id="category-title">Start with what matters</h2></div></div>
                    <div class="mrc-categories">
                        <button class="mrc-category" type="button" data-category="bodyType" data-value="SUV"><i class="fa-solid fa-car-side"></i><strong>Room for every road</strong><span>Browse SUVs <i class="fa-solid fa-arrow-right"></i></span></button>
                        <button class="mrc-category" type="button" data-category="bodyType" data-value="Sedan"><i class="fa-solid fa-car"></i><strong>Everyday, refined</strong><span>Browse sedans <i class="fa-solid fa-arrow-right"></i></span></button>
                        <button class="mrc-category" type="button" data-category="fuelType" data-value="Hybrid"><i class="fa-solid fa-leaf"></i><strong>Efficient by design</strong><span>Explore hybrids <i class="fa-solid fa-arrow-right"></i></span></button>
                        <button class="mrc-category" type="button" data-category="fuelType" data-value="Electric"><i class="fa-solid fa-bolt"></i><strong>Ready for electric</strong><span>Explore EVs <i class="fa-solid fa-arrow-right"></i></span></button>
                    </div>
                </section>

                <section class="mrc-section" id="mrcFeaturedSection" hidden><div class="mrc-section-head"><div><div class="mrc-eyebrow">Picked for you</div><h2>Featured vehicles</h2></div></div><div class="mrc-vehicle-grid" id="mrcFeaturedGrid"></div></section>
                <section class="mrc-section" id="mrcNewSection" hidden><div class="mrc-section-head"><div><div class="mrc-eyebrow">Just arrived</div><h2>New arrivals</h2></div></div><div class="mrc-vehicle-grid" id="mrcNewGrid"></div></section>
                <section class="mrc-section" id="inventory"><div class="mrc-section-head"><div><div class="mrc-eyebrow">The MRC collection</div><h2>Find your next vehicle</h2></div><p>Save favorites and compare up to four cars.</p></div>
                    <div class="mrc-catalog-layout">
                        <aside class="mrc-filters" aria-label="Vehicle filters">
                            <div class="mrc-filter-title"><span>Refine your search</span><button type="button" class="mrc-btn-quiet" id="mrcReset" style="border:0;background:none;color:var(--mrc-green);cursor:pointer;font-size:11px">Reset</button></div>
                            <div class="mrc-filter"><label for="filterMake">Make</label><select class="mrc-control" id="filterMake"><option value="">All makes</option>${makes.map(make => `<option>${escapeHtml(make)}</option>`).join('')}</select></div>
                            <div class="mrc-filter"><label for="filterModel">Model or trim</label><input class="mrc-control" id="filterModel" placeholder="Any model"></div>
                            <div class="mrc-filter"><label>Price (৳)</label><div class="mrc-range"><input class="mrc-control" id="filterMinPrice" type="number" min="0" placeholder="From"><input class="mrc-control" id="filterMaxPrice" type="number" min="0" placeholder="To"></div></div>
                            <div class="mrc-filter"><label>Year</label><div class="mrc-range"><input class="mrc-control" id="filterMinYear" type="number" min="1886" placeholder="From"><input class="mrc-control" id="filterMaxYear" type="number" min="1886" placeholder="To"></div></div>
                            <div class="mrc-filter"><label>Mileage (km)</label><div class="mrc-range"><input class="mrc-control" id="filterMinMileage" type="number" min="0" placeholder="From"><input class="mrc-control" id="filterMaxMileage" type="number" min="0" placeholder="To"></div></div>
                            <div class="mrc-filter"><label>Passenger capacity</label><div class="mrc-range"><input class="mrc-control" id="filterMinPassengers" type="number" min="1" placeholder="Min"><input class="mrc-control" id="filterMaxPassengers" type="number" min="1" placeholder="Max"></div></div>
                            <div class="mrc-filter"><label for="filterBody">Body type</label><select class="mrc-control" id="filterBody"><option value="">Any body type</option><option>SUV</option><option>Sedan</option><option>Hatchback</option><option>MPV</option><option>Wagon</option><option>Coupe</option><option>Pickup</option><option>Van</option><option>Convertible</option></select></div>
                            <div class="mrc-filter"><label for="filterFuel">Fuel type</label><select class="mrc-control" id="filterFuel"><option value="">Any fuel</option><option>Electric</option><option>Hybrid</option><option>Plug-in hybrid</option><option>Petrol</option><option>Diesel</option></select></div>
                            <div class="mrc-filter"><label for="filterSteeringSide">Steering side</label><select class="mrc-control" id="filterSteeringSide"><option value="">Any steering side</option><option value="RHD">RHD · right-hand drive</option><option value="LHD">LHD · left-hand drive</option></select></div>
                            <div class="mrc-filter"><label for="filterSupplyType">Availability source</label><select class="mrc-control" id="filterSupplyType"><option value="">Any source</option><option value="factory_order">Factory order</option><option value="export_stock">Export stock</option><option value="local_stock">Local stock</option></select></div>
                            <div class="mrc-filter"><label>Battery range (km)</label><div class="mrc-range"><input class="mrc-control" id="filterMinBatteryRangeKm" type="number" min="0" placeholder="Min"><input class="mrc-control" id="filterMaxBatteryRangeKm" type="number" min="0" placeholder="Max"></div></div>
                            <div class="mrc-filter"><label>Motor power (kW)</label><div class="mrc-range"><input class="mrc-control" id="filterMinMotorPowerKw" type="number" min="0" placeholder="Min"><input class="mrc-control" id="filterMaxMotorPowerKw" type="number" min="0" placeholder="Max"></div></div>
                            <div class="mrc-filter"><label for="filterTransmission">Transmission</label><select class="mrc-control" id="filterTransmission"><option value="">Any transmission</option><option>Automatic</option><option>Manual</option></select></div>
                            <div class="mrc-filter"><label for="filterEngineSize">Engine size</label><input class="mrc-control" id="filterEngineSize" placeholder="Any engine"></div>
                            <div class="mrc-filter"><label for="filterColor">Color</label><input class="mrc-control" id="filterColor" placeholder="Any color"></div>
                            <div class="mrc-filter"><label for="filterInteriorColor">Interior color</label><input class="mrc-control" id="filterInteriorColor" placeholder="Any interior"></div>
                            <div class="mrc-filter"><label for="filterLocation">Location</label><input class="mrc-control" id="filterLocation" placeholder="Any location"></div>
                            <div class="mrc-filter"><label for="filterSeller">Seller / dealer</label><input class="mrc-control" id="filterSeller" placeholder="Any seller"></div>
                            <div class="mrc-filter"><label for="filterCondition">Condition</label><select class="mrc-control" id="filterCondition"><option value="">New or used</option><option>New</option><option>Used</option><option>Certified pre-owned</option></select></div>
                            <div class="mrc-filter"><label for="filterAvailability">Availability</label><select class="mrc-control" id="filterAvailability"><option value="">Any status</option><option value="in_stock">In stock</option><option value="reserved">Reserved</option><option value="available_by_request">Available by request</option><option value="sold">Sold</option></select></div>
                        </aside>
                        <div>
                            <div class="mrc-catalog-tools"><span class="mrc-catalog-count" id="mrcCatalogCount" aria-live="polite">Loading vehicles…</span><label style="display:flex;align-items:center;gap:8px;font-size:11px">Sort by <select class="mrc-control" id="mrcSort" style="width:auto;min-width:145px"><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="mileage">Mileage</option><option value="popularity">Popularity</option><option value="distance">Distance</option></select></label></div>
                            <div class="mrc-vehicle-grid" id="mrcVehicleGrid" aria-live="polite"></div>
                            <div style="display:flex;justify-content:center;margin-top:18px"><button class="mrc-btn mrc-btn-quiet" type="button" id="mrcLoadMore" hidden>Load more</button></div>
                        </div>
                    </div>
                </section>

                <section class="mrc-section" id="finder"><div class="mrc-finder">
                    <h2>Let’s find a car that fits your life.</h2>
                    <div><label for="finderBudget">Maximum budget (৳)</label><input class="mrc-control" id="finderBudget" type="number" min="0" placeholder="Your budget"></div>
                    <div><label for="finderFuel">Fuel preference</label><select class="mrc-control" id="finderFuel"><option value="">Any fuel</option><option>Electric</option><option>Hybrid</option><option>Plug-in hybrid</option></select></div>
                    <div><label for="finderPassengers">Passengers</label><select class="mrc-control" id="finderPassengers"><option value="">Any</option><option>1–2</option><option>3–5</option><option>6+</option></select></div>
                    <div><label for="finderTransmission">Transmission</label><select class="mrc-control" id="finderTransmission"><option value="">Any transmission</option><option>Automatic</option><option>Manual</option></select></div>
                    <div><label for="finderCondition">Condition</label><select class="mrc-control" id="finderCondition"><option value="">New or used</option><option>New</option><option>Used</option></select></div>
                    <button class="mrc-btn" id="mrcFindCar" type="button">Show matches</button>
                </div></section>

                <section class="mrc-section" id="after-sales"><div class="mrc-support-panel">
                    <div class="mrc-support-copy"><div class="mrc-eyebrow">Here when you need us</div><h2>Support that continues after the keys.</h2><p>We’ll help you understand the next steps around handover, vehicle documents, warranty information and servicing. What’s included depends on the vehicle and supplier—ask us to confirm the details before you buy.</p><a class="mrc-btn" href="${whatsappLink('Hello MRC Auto, I have a question about after-sales support and vehicle ownership.')}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Ask about after-sales support</a></div>
                    <div class="mrc-support-list"><div><i class="fa-solid fa-clipboard-list"></i><span><strong>Before you commit</strong>Review the vehicle details, inspection information and supplier terms.</span></div><div><i class="fa-solid fa-key"></i><span><strong>Handover guidance</strong>Ask about documents, delivery arrangements and what to expect.</span></div><div><i class="fa-solid fa-screwdriver-wrench"></i><span><strong>After-sales questions</strong>We’ll help clarify the warranty and service options that apply to your vehicle.</span></div></div>
                </div></section>
                <section class="mrc-section" id="track-order">
                    <div class="mrc-section-head"><div><div class="mrc-eyebrow">Stay in the know</div><h2>Track your vehicle order</h2></div><p>Follow three clear milestones with the reference and private access code provided by MRC.</p></div>
                    <form id="mrcTrackForm" class="mrc-track-form">
                        <div><label for="mrcTrackReference">Order reference</label><input class="mrc-control" id="mrcTrackReference" maxlength="40" autocomplete="off" required placeholder="MRC-..."></div>
                        <div><label for="mrcTrackCode">Private access code</label><input class="mrc-control" id="mrcTrackCode" type="password" maxlength="128" autocomplete="off" required></div>
                        <button class="mrc-btn" type="submit">View order progress</button>
                    </form>
                    <div id="mrcTrackResult" class="mrc-track-result" role="status" aria-live="polite" hidden></div>
                    <p class="mrc-track-note">Order updates are entered manually by MRC: order received / processed, delivered to port, then on the way to you (or delivered when complete). This page does not process payments or change your order.</p>
                </section>
                <section class="mrc-section" id="mrcRecentSection" hidden><div class="mrc-section-head"><div><div class="mrc-eyebrow">A second look</div><h2>Recently viewed</h2></div></div><div class="mrc-vehicle-grid" id="mrcRecentGrid"></div></section>
            </div>
            <footer class="mrc-footer"><div class="mrc-wrap mrc-footer-row"><a class="mrc-brand" href="#"><span class="mrc-brand-mark">M</span><span>MRC <span style="font-weight:500">AUTO</span></span></a><span>Multi-brand vehicles, with details confirmed before you decide.</span><span><a href="#inventory">Browse cars</a> · <a href="#after-sales">After-sales support</a> · <a href="${whatsappLink('Hello MRC Auto, I have a question about a vehicle.')}" target="_blank" rel="noopener noreferrer">WhatsApp</a></span></div><div class="mrc-wrap mrc-disclaimer">Only listings with an admin-confirmed fixed total and a written price scope are shown. Review the included and excluded costs stated on each listing. Availability and supplier terms still require confirmation. An enquiry does not place an order or reserve a vehicle.</div></footer>
            <div id="mrcOverlay"></div>
            <div id="mrcToast" class="mrc-toast" role="status" hidden></div>`;
    }

    function queryString() {
        const params = new URLSearchParams();
        const fields = {
            q: document.getElementById('mrcSearch').value.trim(),
            make: document.getElementById('filterMake').value || document.getElementById('mrcQuickMake').value,
            model: document.getElementById('filterModel').value.trim(),
            minPrice: document.getElementById('filterMinPrice').value,
            maxPrice: document.getElementById('filterMaxPrice').value,
            minYear: document.getElementById('filterMinYear').value,
            maxYear: document.getElementById('filterMaxYear').value,
            minMileage: document.getElementById('filterMinMileage').value,
            maxMileage: document.getElementById('filterMaxMileage').value,
            minPassengers: document.getElementById('filterMinPassengers').value,
            maxPassengers: document.getElementById('filterMaxPassengers').value,
            minBatteryRangeKm: document.getElementById('filterMinBatteryRangeKm').value,
            maxBatteryRangeKm: document.getElementById('filterMaxBatteryRangeKm').value,
            minMotorPowerKw: document.getElementById('filterMinMotorPowerKw').value,
            maxMotorPowerKw: document.getElementById('filterMaxMotorPowerKw').value,
            bodyType: document.getElementById('filterBody').value,
            fuelType: document.getElementById('filterFuel').value,
            steeringSide: document.getElementById('filterSteeringSide').value,
            supplyType: document.getElementById('filterSupplyType').value,
            transmission: document.getElementById('filterTransmission').value,
            engineSize: document.getElementById('filterEngineSize').value.trim(),
            color: document.getElementById('filterColor').value.trim(),
            interiorColor: document.getElementById('filterInteriorColor').value.trim(),
            location: document.getElementById('filterLocation').value.trim(),
            seller: document.getElementById('filterSeller').value.trim(),
            condition: document.getElementById('filterCondition').value,
            availabilityStatus: document.getElementById('filterAvailability').value,
            sort: document.getElementById('mrcSort').value,
            page: state.page
        };
        Object.entries(fields).forEach(([key, value]) => { if (value !== '' && value != null) params.set(key, value); });
        return params;
    }

    function renderVehicleCard(vehicle) {
        const id = String(vehicle._id || vehicle.id || '');
        const name = vehicleName(vehicle) || 'Vehicle details pending';
        const isFavorite = state.favorites.has(id);
        const image = vehicle.image || (Array.isArray(vehicle.images) && vehicle.images[0]?.url);
        const specs = [
            vehicle.year && `<span><i class="fa-regular fa-calendar"></i>${escapeHtml(vehicle.year)}</span>`,
            vehicle.mileage != null && `<span><i class="fa-solid fa-gauge"></i>${new Intl.NumberFormat().format(vehicle.mileage)} km</span>`,
            vehicle.fuelType && `<span><i class="fa-solid fa-bolt"></i>${escapeHtml(vehicle.fuelType)}</span>`,
            vehicle.batteryRangeKm != null && `<span><i class="fa-solid fa-route"></i>${escapeHtml(vehicle.batteryRangeKm)} km range</span>`,
            vehicle.motorPowerKw != null && `<span><i class="fa-solid fa-gauge-high"></i>${escapeHtml(vehicle.motorPowerKw)} kW</span>`,
            vehicle.transmission && `<span><i class="fa-solid fa-gears"></i>${escapeHtml(vehicle.transmission)}</span>`
        ].filter(Boolean).join('');
        const supplyLabels = { factory_order: 'Factory order', export_stock: 'Export stock', local_stock: 'Local stock' };
        const confirmedDate = vehicle.availabilityConfirmedAt
            ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(vehicle.availabilityConfirmedAt))
            : '';
        const whatsapp = whatsappLink(`Hello MRC Auto, I'm interested in the ${name}${vehicle.price ? ` listed at ${formatPrice(vehicle.price)}` : ''}. Could you confirm its availability and purchase details?`);
        return `<article class="mrc-vehicle-card" data-vehicle-id="${escapeHtml(id)}">
            <div class="mrc-vehicle-image">${image ? `<img loading="lazy" src="${escapeHtml(image)}" alt="${escapeHtml(name)}">` : '<i class="fa-solid fa-car-side" aria-hidden="true" style="font-size:38px;color:#779084"></i>'}
                <span class="mrc-vehicle-badge">${escapeHtml(formatAvailability(vehicle.availabilityStatus))}</span>
                ${vehicle.videoUrl ? '<span class="mrc-video-badge"><i class="fa-solid fa-play"></i> Video</span>' : ''}
                <div class="mrc-vehicle-actions"><button type="button" data-action="favorite" aria-label="${isFavorite ? 'Remove from saved vehicles' : 'Save vehicle'}"><i class="${isFavorite ? 'fa-solid' : 'fa-regular'} fa-heart"></i></button><button type="button" data-action="compare" aria-label="Compare vehicle"><i class="fa-solid fa-scale-balanced"></i></button></div>
            </div>            <div class="mrc-vehicle-info"><div class="mrc-vehicle-sub">${escapeHtml(vehicle.make || '')}</div><h3>${escapeHtml(name)}</h3>
                <div class="mrc-vehicle-flags">${vehicle.steeringSide === 'RHD' ? '<span class="mrc-rhd-badge">RHD · Right-hand drive</span>' : vehicle.steeringSide === 'LHD' ? '<span class="mrc-source-badge">LHD · Left-hand drive</span>' : ''}${vehicle.supplyType ? `<span class="mrc-source-badge">${escapeHtml(supplyLabels[vehicle.supplyType] || vehicle.supplyType)}</span>` : ''}</div>
                <div class="mrc-price">${formatPrice(vehicle.price)} <small>Fixed total</small></div><div class="mrc-pricing-scope">${escapeHtml(vehicle.pricingNotes)}</div><div class="mrc-availability-note">${escapeHtml(formatAvailability(vehicle.availabilityStatus))}${confirmedDate ? ` · Last confirmed ${escapeHtml(confirmedDate)}` : ' · Confirm current status before purchase'}</div><div class="mrc-specs">${specs || '<span>Specifications to be confirmed</span>'}</div>
                <div class="mrc-card-footer"><button class="mrc-btn mrc-btn-quiet" type="button" data-action="details">View details</button><a class="mrc-btn mrc-card-whatsapp" href="${whatsapp}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Enquire</a></div>
            </div></article>`;
    }

    function renderList(target, vehicles) {
        target.innerHTML = vehicles.length ? vehicles.map(renderVehicleCard).join('') : `<div class="mrc-empty"><i class="fa-solid fa-car-side"></i><h3>Verified vehicles are on the way</h3><p>There are no matching published vehicles right now. Check back soon or contact MRC to ask about upcoming inventory.</p><span class="mrc-empty-status">No live inventory shown</span></div>`;
    }

    function openDetails(vehicle) {
        const name = vehicleName(vehicle) || 'Vehicle details';
        const photos = (Array.isArray(vehicle.images) ? vehicle.images.map(image => typeof image === 'string' ? image : image.url).filter(Boolean) : []);
        if (vehicle.image && !photos.includes(vehicle.image)) photos.unshift(vehicle.image);
        state.gallery = { photos, spins: Array.isArray(vehicle.image360) ? vehicle.image360.filter(Boolean) : [], index: 0, spinIndex: 0, mode: 'photos' };
        state.recent.delete(String(vehicle._id || vehicle.id));
        state.recent.add(String(vehicle._id || vehicle.id));
        save('recent', state.recent);
        const fields = [
            ['Make / model', name], ['Year', vehicle.year], ['Trim', vehicle.trim], ['Mileage', vehicle.mileage == null ? null : `${new Intl.NumberFormat().format(vehicle.mileage)} km`], ['Passenger capacity', vehicle.passengerCapacity],
            ['Fuel type', vehicle.fuelType], ['Fuel consumption', vehicle.fuelConsumption], ['Battery range', vehicle.batteryRangeKm == null ? null : `${vehicle.batteryRangeKm} km`], ['Motor power', vehicle.motorPowerKw == null ? null : `${vehicle.motorPowerKw} kW`], ['Steering side', vehicle.steeringSide === 'RHD' ? 'RHD · Right-hand drive' : vehicle.steeringSide === 'LHD' ? 'LHD · Left-hand drive' : null], ['Transmission', vehicle.transmission], ['Engine size', vehicle.engineSize], ['Body type', vehicle.bodyType], ['Exterior color', vehicle.color], ['Interior color', vehicle.interiorColor],
            ['Availability source', vehicle.supplyType], ['Price scope', vehicle.pricingNotes], ['Location', vehicle.location], ['Condition', vehicle.condition], ['Availability', formatAvailability(vehicle.availabilityStatus)], ['Last availability confirmation', vehicle.availabilityConfirmedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(vehicle.availabilityConfirmedAt)) : null], ['Warranty', vehicle.warranty?.description || vehicle.warranty],
            ['Inspection', vehicle.inspectionReport?.summary || vehicle.inspectionReport]
        ].filter(([, value]) => value != null && value !== '');
        const image = state.gallery.photos[0] || state.gallery.spins[0];
        const gallery = image ? `<div style="position:relative;margin-bottom:16px"><img id="mrcDetailImage" src="${escapeHtml(image)}" alt="${escapeHtml(name)}" style="width:100%;height:230px;object-fit:cover;border-radius:8px">${state.gallery.photos.length > 1 || state.gallery.spins.length > 0 ? `<div style="display:flex;justify-content:center;gap:8px;margin-top:8px">${state.gallery.photos.length > 1 || state.gallery.spins.length > 1 ? '<button class="mrc-btn mrc-btn-quiet" data-action="gallery-prev" type="button">Previous</button><button class="mrc-btn mrc-btn-quiet" data-action="gallery-next" type="button">Next</button>' : ''}${state.gallery.spins.length ? '<button class="mrc-btn mrc-btn-quiet" data-action="gallery-360" type="button">360° view</button>' : ''}</div>` : ''}</div>` : '';
        const verification = [
            vehicle.vinVerified && 'VIN checked',
            vehicle.ownershipVerified && 'Ownership documents checked',
            vehicle.inspectionVerified && 'Inspection recorded'
        ].filter(Boolean);
        const mediaVideo = vehicle.videoUrl ? `<div class="mrc-detail-video"><h3>Vehicle video</h3><video controls preload="metadata" playsinline src="${escapeHtml(vehicle.videoUrl)}">Your browser does not support video playback.</video></div>` : '';
        const wa = whatsappLink(`Hello MRC Auto, I'd like to discuss buying the ${name}. Please confirm current availability, total price and next steps.`);
        showModal(`<button class="mrc-modal-close" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button>${gallery}${mediaVideo}<div class="mrc-eyebrow">${escapeHtml(vehicle.make || 'MRC Auto')}</div><h2>${escapeHtml(name)}</h2><p class="mrc-detail-price">${formatPrice(vehicle.price)} <span>Fixed total · ${escapeHtml(formatAvailability(vehicle.availabilityStatus))}</span></p>${verification.length ? `<div class="mrc-verification">${verification.map(item => `<span><i class="fa-solid fa-circle-check"></i> ${escapeHtml(item)}</span>`).join('')}</div>` : ''}<div class="mrc-detail-specs">${fields.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('') || '<span>Specifications will be confirmed with the seller.</span>'}</div>${vehicle.description ? `<p class="mrc-detail-description">${escapeHtml(vehicle.description)}</p>` : ''}${Array.isArray(vehicle.features) && vehicle.features.length ? `<div class="mrc-detail-features"><h3>Features</h3><ul>${vehicle.features.map(feature => `<li>${escapeHtml(feature)}</li>`).join('')}</ul></div>` : ''}<div class="mrc-detail-note"><i class="fa-solid fa-circle-info"></i> The fixed total scope is listed above. Confirm the vehicle’s current availability, condition and purchase terms with MRC before making a decision.</div><div class="mrc-detail-actions"><a class="mrc-btn mrc-card-whatsapp" href="${wa}" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp"></i> Discuss on WhatsApp</a><button class="mrc-btn mrc-btn-quiet" type="button" data-action="inquire" data-id="${escapeHtml(vehicle._id || vehicle.id)}">Request a call</button></div>`);
    }

    function showModal(content) {
        document.getElementById('mrcOverlay').innerHTML = `<div class="mrc-modal-backdrop" role="presentation"><section class="mrc-modal" role="dialog" aria-modal="true">${content}</section></div>`;
    }

    function showRequestForm(vehicle) {
        const name = vehicle ? vehicleName(vehicle) : 'MRC vehicle enquiry';
        const vehicleId = vehicle ? String(vehicle._id || vehicle.id || '') : '';
        showModal(`<button class="mrc-modal-close" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button><h2>Enquire about this vehicle</h2><p>Your details will be sent securely to MRC so the team can follow up. This is not a reservation or purchase.</p><form id="mrcLeadForm" class="mrc-form-grid"><input id="leadVehicleId" type="hidden" value="${escapeHtml(vehicleId)}"><div class="mrc-wide"><label for="leadVehicleName">Vehicle</label><input class="mrc-control" id="leadVehicleName" value="${escapeHtml(name)}" readonly></div><div><label for="leadName">Your name</label><input class="mrc-control" id="leadName" maxlength="120" required autocomplete="name"></div><div><label for="leadPhone">Phone</label><input class="mrc-control" id="leadPhone" type="tel" maxlength="24" required autocomplete="tel"></div><div class="mrc-wide"><label for="leadEmail">Email (optional)</label><input class="mrc-control" id="leadEmail" type="email" maxlength="254" autocomplete="email"></div><div class="mrc-wide"><label for="leadCustomization">Customizations or modifications (optional)</label><textarea class="mrc-control" id="leadCustomization" maxlength="1500" rows="3" placeholder="Describe the changes you would like us to check with the supplier."></textarea></div><div class="mrc-wide"><label for="leadMessage">Questions or other requirements</label><textarea class="mrc-control" id="leadMessage" maxlength="1500" rows="3" placeholder="Availability, inspection, viewing…"></textarea></div><label class="mrc-consent mrc-wide"><input id="leadConsent" type="checkbox" required> I agree MRC Auto may use my contact details to respond to this vehicle enquiry.</label><div class="mrc-wide"><button class="mrc-btn" type="submit">Send enquiry to MRC</button></div></form>`);
    }

    function toast(message) {
        const element = document.getElementById('mrcToast');
        element.textContent = message;
        element.hidden = false;
        clearTimeout(toast.timer);
        toast.timer = setTimeout(() => { element.hidden = true; }, 3500);
    }

    function updateCounts() {
        document.getElementById('mrcFavoriteCount').textContent = state.favorites.size;
        document.getElementById('mrcCompareCount').textContent = state.compare.size;
    }

    async function loadVehicles(append) {
        const grid = document.getElementById('mrcVehicleGrid');
        if (!append) grid.innerHTML = '<div class="mrc-empty"><i class="fa-solid fa-spinner fa-spin"></i><h3>Loading published inventory</h3></div>';
        try {
            const response = await fetch(`/api/vehicles?${queryString().toString()}`);
            if (!response.ok) throw new Error(`Vehicle catalog request failed (${response.status})`);
            const data = await response.json();
            if (!data.success || !Array.isArray(data.vehicles)) throw new Error('Vehicle catalog response was invalid');
            state.vehicles = append ? state.vehicles.concat(data.vehicles) : data.vehicles;
            data.vehicles.forEach(vehicle => state.vehicleCache.set(String(vehicle._id || vehicle.id), vehicle));
            state.total = Number(data.total) || state.vehicles.length;
            renderList(grid, append ? data.vehicles : state.vehicles);
            document.getElementById('mrcCatalogCount').textContent = `${state.total} published vehicle ${state.total === 1 ? 'listing' : 'listings'}`;
            document.getElementById('mrcLoadMore').hidden = state.vehicles.length >= state.total;
            renderCuratedSections();
            renderRecent();
        } catch (error) {
            console.error('Unable to load vehicle inventory:', error);
            state.vehicles = [];
            grid.innerHTML = `<div class="mrc-empty"><i class="fa-solid fa-triangle-exclamation"></i><h3>Inventory could not be loaded</h3><p>${escapeHtml(error.message)}. Please try again later.</p></div>`;
            document.getElementById('mrcCatalogCount').textContent = 'Inventory unavailable';
            document.getElementById('mrcLoadMore').hidden = true;
        }
    }

    function renderRecent() {
        const recent = [...state.recent].map(vehicleById).filter(Boolean).slice(-4).reverse();
        const section = document.getElementById('mrcRecentSection');
        section.hidden = !recent.length;
        if (recent.length) renderList(document.getElementById('mrcRecentGrid'), recent);
    }

    function renderCuratedSections() {
        const featured = state.vehicles.filter(vehicle => vehicle.featured).slice(0, 4);
        const arrivals = state.vehicles.slice(0, 4);
        document.getElementById('mrcFeaturedSection').hidden = featured.length === 0;
        document.getElementById('mrcNewSection').hidden = arrivals.length === 0;
        if (featured.length) renderList(document.getElementById('mrcFeaturedGrid'), featured);
        if (arrivals.length) renderList(document.getElementById('mrcNewGrid'), arrivals);
    }

    function setFiltersAndSearch() {
        state.page = 1;
        loadVehicles(false);
    }

    function showCollection(collection, title) {
        const vehicles = [...collection].map(vehicleById).filter(Boolean);
        if (title === 'Compare vehicles' && vehicles.length) {
            const rows = [
                ['Vehicle', vehicle => vehicleName(vehicle)],
                ['Price', vehicle => formatPrice(vehicle.price)],
                ['Year', vehicle => vehicle.year],
                ['Age', vehicle => vehicle.year ? `${new Date().getFullYear() - vehicle.year} years` : null],
                ['Mileage', vehicle => vehicle.mileage == null ? null : `${new Intl.NumberFormat().format(vehicle.mileage)} km`],
                ['Fuel type', vehicle => vehicle.fuelType],
                ['Battery range', vehicle => vehicle.batteryRangeKm == null ? null : `${vehicle.batteryRangeKm} km`],
                ['Motor power', vehicle => vehicle.motorPowerKw == null ? null : `${vehicle.motorPowerKw} kW`],
                ['Steering side', vehicle => vehicle.steeringSide === 'RHD' ? 'RHD · Right-hand drive' : vehicle.steeringSide],
                ['Availability source', vehicle => vehicle.supplyType],
                ['Fuel consumption', vehicle => vehicle.fuelConsumption],
                ['Transmission', vehicle => vehicle.transmission],
                ['Features', vehicle => Array.isArray(vehicle.features) ? vehicle.features.join(', ') : null],
                ['Warranty', vehicle => vehicle.warranty?.description],
                ['Availability', vehicle => vehicle.availabilityStatus]
            ];
            const table = `<div class="mrc-compare-wrap"><table class="mrc-compare-table"><tbody>${rows.map(([label, read]) => {
                const values = vehicles.map(vehicle => String(read(vehicle) || 'Not provided'));
                const different = new Set(values).size > 1;
                return `<tr><th>${escapeHtml(label)}</th>${values.map(value => `<td class="${different ? 'mrc-different' : ''}">${escapeHtml(value)}</td>`).join('')}</tr>`;
            }).join('')}</tbody></table></div>`;
            showModal(`<button class="mrc-modal-close" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button><h2>Compare vehicles</h2><p>Differences are highlighted. Missing or unverified specifications are labeled.</p>${table}`);
            return;
        }
        showModal(`<button class="mrc-modal-close" data-close aria-label="Close"><i class="fa-solid fa-xmark"></i></button><h2>${escapeHtml(title)}</h2><p>Your saved vehicles are stored in this browser.</p><div class="mrc-vehicle-grid">${vehicles.length ? vehicles.map(renderVehicleCard).join('') : '<div class="mrc-empty"><h3>No vehicles here yet</h3><p>Save a vehicle from the catalog when inventory is available.</p></div>'}</div>`);
    }

    render();
    const themeKey = 'mrc-theme';
    if (localStorage.getItem(themeKey) === 'dark') {
        document.body.classList.add('dark-mode');
        document.getElementById('mrcTheme').innerHTML = '<i class="fa-solid fa-sun"></i>';
    }
    updateCounts();
    loadVehicles(false);

    root.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (button && button.id === 'mrcTheme') {
            document.body.classList.toggle('dark-mode');
            localStorage.setItem(themeKey, document.body.classList.contains('dark-mode') ? 'dark' : 'light');
            button.innerHTML = `<i class="fa-solid ${document.body.classList.contains('dark-mode') ? 'fa-sun' : 'fa-moon'}"></i>`;
            return;
        }
        if (button && button.id === 'mrcMenu') {
            document.getElementById('mrcNavLinks').classList.toggle('is-open');
            return;
        }
        if (button && button.id === 'mrcFavorites') { showCollection(state.favorites, 'Saved vehicles'); return; }
        if (button && button.id === 'mrcCompare') { showCollection(state.compare, 'Compare vehicles'); return; }
        if (button && button.id === 'mrcReset') {
            ['mrcSearch', 'mrcQuickMake', 'filterMake', 'filterModel', 'filterMinPrice', 'filterMaxPrice', 'filterMinYear', 'filterMaxYear', 'filterMinMileage', 'filterMaxMileage', 'filterMinPassengers', 'filterMaxPassengers', 'filterMinBatteryRangeKm', 'filterMaxBatteryRangeKm', 'filterMinMotorPowerKw', 'filterMaxMotorPowerKw', 'filterBody', 'filterFuel', 'filterSteeringSide', 'filterSupplyType', 'filterTransmission', 'filterEngineSize', 'filterColor', 'filterInteriorColor', 'filterLocation', 'filterSeller', 'filterCondition', 'filterAvailability', 'mrcSort'].forEach(id => { const field = document.getElementById(id); field.value = id === 'mrcSort' ? 'newest' : ''; });
            setFiltersAndSearch();
            return;
        }
        if (button && button.id === 'mrcLoadMore') {
            state.page += 1;
            loadVehicles(true);
            return;
        }
        if (button && button.id === 'mrcFindCar') {
            const budget = document.getElementById('finderBudget').value;
            const fuel = document.getElementById('finderFuel').value;
            const passengers = document.getElementById('finderPassengers').value;
            document.getElementById('filterMaxPrice').value = budget;
            document.getElementById('filterFuel').value = fuel;
            document.getElementById('filterTransmission').value = document.getElementById('finderTransmission').value;
            document.getElementById('filterCondition').value = document.getElementById('finderCondition').value;
            document.getElementById('filterMinMileage').value = '';
            document.getElementById('filterMaxMileage').value = '';
            document.getElementById('filterMinPassengers').value = passengers === '1–2' ? '1' : passengers === '3–5' ? '3' : passengers === '6+' ? '6' : '';
            document.getElementById('filterMaxPassengers').value = passengers === '1–2' ? '2' : passengers === '3–5' ? '5' : '';
            setFiltersAndSearch();
            document.getElementById('inventory').scrollIntoView({ behavior: 'smooth' });
            return;
        }
        if (button && button.dataset.make) {
            document.getElementById('filterMake').value = button.dataset.make;
            setFiltersAndSearch();
            document.getElementById('inventory').scrollIntoView({ behavior: 'smooth' });
            return;
        }
        if (button && button.dataset.category) {
            const field = button.dataset.category === 'bodyType' ? 'filterBody' : 'filterFuel';
            document.getElementById(field).value = button.dataset.value;
            setFiltersAndSearch();
            document.getElementById('inventory').scrollIntoView({ behavior: 'smooth' });
            return;
        }
        const action = button && button.dataset.action;
        if (action) {
            const card = button.closest('[data-vehicle-id]');
            const vehicleId = button.dataset.id || (card && card.dataset.vehicleId);
            const vehicle = vehicleById(vehicleId);
            if (action === 'gallery-360' || action === 'gallery-prev' || action === 'gallery-next') {
                if (!state.gallery) return;
                if (action === 'gallery-360') {
                    state.gallery.mode = state.gallery.mode === '360' ? 'photos' : '360';
                    state.gallery.index = 0;
                    state.gallery.spinIndex = 0;
                } else if (state.gallery.mode === '360' && state.gallery.spins.length) {
                    const direction = action === 'gallery-next' ? 1 : -1;
                    state.gallery.spinIndex = (state.gallery.spinIndex + direction + state.gallery.spins.length) % state.gallery.spins.length;
                } else if (state.gallery.photos.length) {
                    const direction = action === 'gallery-next' ? 1 : -1;
                    state.gallery.index = (state.gallery.index + direction + state.gallery.photos.length) % state.gallery.photos.length;
                    state.gallery.mode = 'photos';
                }
                const current = state.gallery.mode === '360'
                    ? state.gallery.spins[state.gallery.spinIndex]
                    : state.gallery.photos[state.gallery.index] || state.gallery.spins[0];
                const image = document.getElementById('mrcDetailImage');
                if (image && current) image.src = current;
                const toggle = root.querySelector('[data-action="gallery-360"]');
                if (toggle) toggle.textContent = state.gallery.mode === '360' ? 'Photo gallery' : '360° view';
                return;
            }
            if (action === 'details' && vehicle) openDetails(vehicle);
            if (action === 'inquire') showRequestForm(vehicle);
            if (action === 'favorite' && vehicleId) {
                state.favorites.has(vehicleId) ? state.favorites.delete(vehicleId) : state.favorites.add(vehicleId);
                save('favorites', state.favorites);
                updateCounts();
                if (card) button.innerHTML = `<i class="${state.favorites.has(vehicleId) ? 'fa-solid' : 'fa-regular'} fa-heart"></i>`;
            }
            if (action === 'compare' && vehicleId) {
                if (state.compare.has(vehicleId)) state.compare.delete(vehicleId);
                else if (state.compare.size >= 4) { toast('Compare up to four vehicles at a time.'); return; }
                else state.compare.add(vehicleId);
                save('compare', state.compare);
                updateCounts();
                toast(state.compare.has(vehicleId) ? 'Added to vehicle comparison.' : 'Removed from comparison.');
            }
            return;
        }
        if (button && button.hasAttribute('data-close')) { document.getElementById('mrcOverlay').innerHTML = ''; return; }
        if (event.target.classList.contains('mrc-modal-backdrop')) document.getElementById('mrcOverlay').innerHTML = '';
        const navLink = event.target.closest('#mrcNavLinks a');
        if (navLink) document.getElementById('mrcNavLinks').classList.remove('is-open');
    });

    root.addEventListener('submit', event => {
        if (event.target.id === 'mrcSearchForm') {
            event.preventDefault();
            setFiltersAndSearch();
            document.getElementById('mrcSuggestions').hidden = true;
        }
        if (event.target.id === 'mrcLeadForm') {
            event.preventDefault();
            submitVehicleEnquiry(event.target);
        }
        if (event.target.id === 'mrcTrackForm') {
            event.preventDefault();
            lookupVehicleOrder(event.target);
        }
    });

    async function submitVehicleEnquiry(form) {
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        try {
            const response = await fetch('/api/vehicle-enquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    vehicleId: document.getElementById('leadVehicleId').value || null,
                    customerName: document.getElementById('leadName').value.trim(),
                    phone: document.getElementById('leadPhone').value.trim(),
                    email: document.getElementById('leadEmail').value.trim(),
                    message: document.getElementById('leadMessage').value.trim(),
                    customization: document.getElementById('leadCustomization').value.trim(),
                    consent: document.getElementById('leadConsent').checked
                })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success || !data.enquiry) {
                throw new Error(data.message || `Enquiry request failed (${response.status})`);
            }
            document.getElementById('mrcOverlay').innerHTML = '';
            toast(`Enquiry sent to MRC. Reference: ${data.enquiry.reference}`);
        } catch (error) {
            toast(error.message || 'Unable to send your enquiry. Please try again later.');
        } finally {
            button.disabled = false;
        }
    }

    async function lookupVehicleOrder(form) {
        const result = document.getElementById('mrcTrackResult');
        const button = form.querySelector('[type="submit"]');
        button.disabled = true;
        result.hidden = false;
        result.innerHTML = '<div class="mrc-track-message">Checking your order details…</div>';
        try {
            const response = await fetch('/api/vehicle-orders/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    reference: document.getElementById('mrcTrackReference').value.trim(),
                    trackingCode: document.getElementById('mrcTrackCode').value.trim()
                })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success || !data.order) {
                throw new Error(data.message || `Tracking request failed (${response.status})`);
            }
            const order = data.order;
            const formatDate = value => {
                const date = new Date(value);
                return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
            };
            const progress = [
                ['order_received', 'Order received / processed'],
                ['delivered_to_port', 'Delivered to port'],
                [order.status === 'delivered' ? 'delivered' : 'on_the_way', order.status === 'delivered' ? 'Delivered' : 'On the way to you']
            ];
            const activeIndex = progress.findIndex(([status]) => status === order.status);
            const steps = progress.map(([status, label], index) => `<li class="${index <= activeIndex ? 'is-complete' : ''} ${status === order.status ? 'is-current' : ''}">${escapeHtml(label)}</li>`).join('');
            const cancellation = order.status === 'cancelled' ? `<p class="mrc-track-current">${escapeHtml(order.statusLabel)}</p>` : '';
            result.innerHTML = `<article class="mrc-track-card"><div class="mrc-track-summary"><div><span class="mrc-track-label">Order ${escapeHtml(order.reference)}</span><h3>${escapeHtml(order.vehicle)}</h3></div><span class="mrc-track-status">${escapeHtml(order.statusLabel)}</span></div>${order.customerUpdate ? `<p class="mrc-track-current">${escapeHtml(order.customerUpdate)}</p>` : ''}${cancellation}${order.estimatedDelivery ? `<p class="mrc-track-eta">Estimated delivery: <strong>${escapeHtml(formatDate(order.estimatedDelivery))}</strong></p>` : ''}<ol class="mrc-order-progress">${steps}</ol><p class="mrc-track-updated">Last updated ${escapeHtml(formatDate(order.updatedAt))}</p></article>`;
        } catch (error) {
            result.innerHTML = `<div class="mrc-track-message mrc-track-error">${escapeHtml(error.message || 'Unable to load order progress. Please try again later.')}</div>`;
        } finally {
            button.disabled = false;
        }
    }

    root.addEventListener('change', event => {
        if (event.target.matches('#mrcQuickMake')) document.getElementById('filterMake').value = event.target.value;
        if (event.target.matches('#filterMake')) document.getElementById('mrcQuickMake').value = event.target.value;
        if (event.target.matches('.mrc-filters select, .mrc-filters input, #mrcSort')) setFiltersAndSearch();
    });

    root.addEventListener('input', event => {
        if (event.target.matches('#mrcSearch')) {
            clearTimeout(state.searchTimer);
            state.searchTimer = setTimeout(() => loadSuggestions(event.target.value.trim()), 180);
        }
        if (event.target.matches('#filterModel, #filterMinPrice, #filterMaxPrice, #filterMinYear, #filterMaxYear, #filterMinMileage, #filterMaxMileage, #filterMinPassengers, #filterMaxPassengers, #filterMinBatteryRangeKm, #filterMaxBatteryRangeKm, #filterMinMotorPowerKw, #filterMaxMotorPowerKw, #filterEngineSize, #filterColor, #filterInteriorColor, #filterLocation, #filterSeller')) {
            clearTimeout(state.filterTimer);
            state.filterTimer = setTimeout(setFiltersAndSearch, 350);
        }
    });

    async function loadSuggestions(query) {
        const container = document.getElementById('mrcSuggestions');
        if (!query) { container.hidden = true; return; }
        try {
            const response = await fetch(`/api/vehicles/suggestions?q=${encodeURIComponent(query)}`);
            if (!response.ok) throw new Error(`Vehicle suggestions request failed (${response.status})`);
            const data = await response.json();
            const suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
            container.innerHTML = suggestions.length
                ? suggestions.map(item => `<button class="mrc-suggestion" type="button" data-suggestion="${escapeHtml(item.label)}">${escapeHtml(item.label)} <span style="float:right;color:var(--mrc-muted)">${escapeHtml(item.type)}</span></button>`).join('')
                : `<div class="mrc-suggestion" style="color:var(--mrc-muted)">No matching published vehicles yet.</div>`;
            container.hidden = false;
        } catch (error) {
            console.error('Unable to load vehicle suggestions:', error);
            container.hidden = true;
        }
    }

    root.addEventListener('click', event => {
        const suggestion = event.target.closest('[data-suggestion]');
        if (suggestion) {
            document.getElementById('mrcSearch').value = suggestion.dataset.suggestion;
            document.getElementById('mrcSuggestions').hidden = true;
            setFiltersAndSearch();
        }
    });
})();
