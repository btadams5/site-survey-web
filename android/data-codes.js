/* Installer sign-code field guide. Researched December 2026 from each city's posted ordinance or handouts.
   Codes change. When in doubt, the permit and the city's inspector win. */
window.CODE_DATA = {
  researched: 'December 2026',
  cities: [
    { name: 'Nashville', j: 'metro' }, { name: 'White Bridge', j: 'metro' }, { name: 'Bellevue', j: 'metro' },
    { name: 'Franklin', j: 'franklin' }, { name: 'Hendersonville', j: 'hendersonville' }, { name: 'Clarksville', j: 'clarksville' },
    { name: 'Spring Hill', j: 'springhill' }, { name: 'Smyrna', j: 'smyrna' }, { name: 'Nolensville', j: 'nolensville' },
    { name: 'Murfreesboro', j: 'murfreesboro' }, { name: 'Mt. Juliet', j: 'mtjuliet' }, { name: 'Ashland City', j: 'ashlandcity' },
    { name: 'Kingston Springs', j: 'kingstonsprings' }, { name: 'Fairview', j: 'fairview' }, { name: 'College Grove', j: 'williamson' },
    { name: 'La Vergne', j: 'lavergne' }, { name: 'Gallatin', j: 'gallatin' }, { name: 'Dickson', j: 'dickson' },
  ],
  everywhere: [
    'Never put a sign in the public right-of-way (ROW), on a utility pole, on a tree, or in a median. Every city on this list bans it.',
    'The ROW usually extends past the curb. Behind the sidewalk, or behind the utility pole line where there is no sidewalk, is usually outside it, but check the plat, the permit drawing or the city GIS map.',
    'Keep corners and driveways clear so drivers can see. Every city has a sight-triangle rule.',
    'Call Tennessee 811 (dial 811 or tn811.com) before digging any post hole, at least 3 working days ahead, and wait for the marks.',
    'Campaign signs follow state law (T.C.A. 2-7-143): private property only, outside the ROW, more than 100 ft from a polling place.',
    'Work-height limit: our insurance covers work at 20 ft and below. Anything higher needs the owner\'s OK first.',
  ],
  jurisdictions: {
    metro: {
      name: 'Metro Nashville–Davidson County', county: 'Davidson', status: 'good',
      covers: 'Nashville, White Bridge, Bellevue. NOT the separate small cities inside Davidson County (Belle Meade, Forest Hills, Oak Hill, Berry Hill, Goodlettsville), which have their own rules. Downtown (DTC) and historic overlays have extra rules.',
      contact: { office: 'Metro Codes – Zoning Examiners', phone: '615-862-6500', web: 'https://www.nashville.gov/departments/codes' },
      sources: [{ t: 'Metro Code Ch. 17.32 Sign Regulations (via Zoneomics transcription)', u: 'https://www.zoneomics.com/code/nashville-TN/chapter_9' },
                { t: 'Metro Codes "Permitting a Ground Sign" brochure', u: 'https://filetransfer.nashville.gov/portals/0/sitecontent/Codes/docs/public_docs/brochure_ground_sign_legal.pdf' }],
      headline: 'Post & panel 2½–10 ft tall: at least 15 ft back from the ROW',
      install: [
        { h: 'Ground / post & panel: distance from the street', items: [
          'Sign more than 2½ ft tall but under 10 ft of ground clearance: at least 15 ft from the ROW (districts with a front setback)',
          'Sign with more than 10 ft of ground clearance (tall pole sign): at least 10 ft from the ROW',
          'Signs under 2½ ft tall: the city diagram shows them close to the property line (about 2 ft). Confirm on the permit',
          'Never in the required rear setback',
          'Ground signs on different street frontages of the same lot must be at least 100 ft apart' ] },
        { h: 'Temporary signs (yard signs, banners, real estate)', items: [
          'Single-family or duplex lot: 1 sign, 6 sq ft max, 6 ft tall max',
          'Triplex or fourplex: 2 signs, 12 sq ft total (6 sq ft each), 6 ft tall',
          'All other uses: 1 sq ft per 10 ft of frontage, up to 32 sq ft, 10 ft tall max',
          'Temporary signs taller than 2½ ft: 15 ft from the ROW. Never in side or rear setbacks',
          'For-sale/lease or opening/closing signs: up to 30 days before, up for 60 days max (or until permanent signs go up)',
          'Event signs: no more than 14 days before, removed within 7 days after',
          'Real estate signs: residential 6 sq ft / 6 ft; commercial under 32 sq ft / 10 ft; 1 per street frontage',
          'Construction signs: residential 6 sq ft / 6 ft (after the building permit); commercial 32 sq ft / 10 ft, 100 ft apart' ] },
        { h: 'Not allowed', items: [
          'Portable signs (A-frames and sandwich boards usually count as portable)',
          'Wind signs, pennants and streamers under 10 ft (feather flags count; treat them as not allowed)',
          'Signs on public property, utility poles, benches, bus shelters, or painted on pavement',
          'Advertising vehicles parked as signs',
          'Red or green lights within 10 ft of the ROW or within 100 ft of a traffic light' ] },
        { h: 'Permit', items: [
          'Zoning permit plus building permit before installing. Electrical permit if lit',
          'Engineer-stamped drawing for a new freestanding sign over 120 sq ft or over 20 ft tall',
          'Multi-tenant property: owner\'s consent form needed' ] },
      ],
    },
    franklin: {
      name: 'City of Franklin', county: 'Williamson', status: 'good',
      covers: 'Franklin (city limits). Historic district (HPO) design guidelines override where they conflict.',
      contact: { office: 'Franklin Planning & Sustainability / Building & Neighborhood Services', phone: '', web: 'https://www.franklintn.gov' },
      sources: [{ t: 'Franklin Zoning Ordinance Ch. 15 Signs (eff. Jan 13, 2026)', u: 'https://web.franklintn.gov/FlippingBook/FranklinZoningOrdinance/270/' },
                { t: 'Franklin campaign/prohibited sign handout', u: 'https://franklintn.gov/home/showpublisheddocument/30556/637626557918530000' }],
      headline: 'Signs can sit AT the property line, but never in the ROW',
      install: [
        { h: 'Monument signs', items: [
          'Setback: at the property line (not in the ROW)',
          'Top of the sign area: 6 ft max, measured from the centerline of the adjacent road. Whole structure 8 ft max',
          '1 per lot per street frontage. 32 sq ft per side. Structure 100 sq ft max',
          'Must have a brick, natural stone, cultured stone, or concrete frame around the sign area' ] },
        { h: 'Temporary signs', items: [
          '2 per lot (or 1 per storefront if on the facade)',
          '32 sq ft per side. Residential lots: 6 sq ft per side',
          'Freestanding: 6 ft tall max, at the property line. No lights',
          'Up to 3 months in any 12-month period',
          'Construction-site signs: up to 5, 32 sq ft per side, 6 ft tall, fabric/canvas' ] },
        { h: 'Sandwich boards', items: [
          'Count as "convenience signs" only at entrance and exit locations: 4.5 sq ft per side',
          'In the right-of-way only in the historic district (HPO) as allowed by city code' ] },
        { h: 'Not allowed', items: [
          'Anything not expressly listed as allowed, so feather flags are out',
          'Inflatables over 18", moving signs, signs on parked vehicles, trailer signs',
          'LED message centers / LED screens, string lights on signs, roof signs',
          'Signs on trees, rocks or vegetation. Bench signs' ] },
        { h: 'Sight lines', items: [ 'Signs may not block the view of pedestrians or drivers' ] },
      ],
    },
    hendersonville: {
      name: 'City of Hendersonville', county: 'Sumner', status: 'good',
      covers: 'Hendersonville and its planning region.',
      contact: { office: 'Hendersonville Planning Dept., 101 Maple Dr N', phone: '615-264-5316', web: 'https://www.hvilletn.org' },
      sources: [{ t: 'Hendersonville Zoning Ordinance 2025-19, Ch. 13 Signs', u: 'https://www.hvilletn.org/376/Zoning-Ordinance' },
                { t: 'City temporary sign and prohibited sign handouts', u: 'https://www.hvilletn.org/DocumentCenter/View/505/Temporary-Ground-Signs---Commercial-PDF' }],
      headline: 'At least 12 ft from the edge of pavement AND outside the ROW',
      install: [
        { h: 'Ground signs (permanent and temporary)', items: [
          'Outside the ROW, and never closer than 12 ft to the edge of pavement',
          'Never where it blocks a driver\'s view' ] },
        { h: 'Temporary ground signs', items: [
          'Rigid material only. No banners as ground signs',
          'Commercial zones: 1 per lot, 12 sq ft, 6 ft tall, 45 days a year (up to three 15-day periods). $25 permit',
          'Residential zones: 1 per lot, 9 sq ft, 4 ft tall. Commercial messages need a permit (no fee)',
          'Real estate: residential 9 sq ft / 4 ft; commercial 20 sq ft / 8 ft; 1 per street frontage',
          'Sandwich board: 1 per business, 10 sq ft, 5 ft tall, business hours only' ] },
        { h: 'Banners', items: [
          'Commercial, office and industrial zones: 1 per business, 40 sq ft, flat on the wall, 60 days a year, permit required',
          'Banners not allowed in residential districts (city handout also lists Office)' ] },
        { h: 'Not allowed', items: [
          'Feather, blade, swooper and teardrop flags',
          'Inflatables, pennants, streamers, beacons, flashing or animated signs',
          'Signs on utility poles, fences, benches, trees. Vehicle signs. Roof signs' ] },
      ],
    },
    clarksville: {
      name: 'City of Clarksville', county: 'Montgomery', status: 'good',
      covers: 'Clarksville city limits (unincorporated Montgomery County has a separate resolution).',
      contact: { office: 'Clarksville Building & Codes', phone: '', web: 'https://www.cityofclarksville.com' },
      sources: [{ t: 'Clarksville Zoning Ordinance Ch. 8 Sign Regulations (via Zoneomics; verify with the city)', u: 'https://www.zoneomics.com/code/clarksville-TN/chapter_10' }],
      headline: 'Temporary signs need a 10-day permit. Office zones: only low signs within 20 ft of the front line',
      install: [
        { h: 'Ground / post & panel', items: [
          'Office and IC districts: only "low profile" signs (3½ ft max) within 20 ft of the front property line. They may go up to the line, outside the ROW',
          'Downtown (CBD): ground signs 3½ ft max within 15 ft of a driveway or street, 5 ft max beyond that. Never over the ROW',
          'Where Codes calls a spot hazardous, keep 3½–10 ft above grade clear' ] },
        { h: 'Temporary signs', items: [
          'Generally banned, with these exceptions',
          'Commercial temporary sign: up to 24 sq ft with a 10-day permit, 1 permit per business per lot per quarter',
          'Nonprofit and civic events: up to 32 sq ft, no more than 30 days before, removed within 5 days after',
          'Never fixed to poles or trees in the ROW, and never blocking views at intersections',
          'Banners only if attached at all corners to the building' ] },
        { h: 'Sandwich boards', items: [
          '1 per business, business hours only. 6 sq ft per face, 3 ft tall, 2 ft wide',
          'Leave 5 ft of clear sidewalk. Stay out of ADA routes, exits and driveways. Permit required' ] },
        { h: 'Not allowed', items: [ 'Signs over the ROW or on utility poles', 'LED/digital boards except time, temperature or fuel prices', 'Flashing lights in residential, office, historic and industrial districts' ] },
      ],
    },
    springhill: {
      name: 'City of Spring Hill', county: 'Maury / Williamson', status: 'good',
      covers: 'Spring Hill (both counties).',
      contact: { office: 'Spring Hill Development Services / Building Official', phone: '', web: 'https://springhilltn.org' },
      sources: [{ t: 'Spring Hill Unified Development Code, Article 12 Signs (rev. Dec 2025)', u: 'https://springhilltn.org/588/Unified-Development-Code' }],
      headline: 'All freestanding signs: at least 5 ft from ANY lot line',
      install: [
        { h: 'Freestanding signs', items: [
          'At least 5 ft from any lot line',
          'Standard freestanding sign: 1 per lot, 32 sq ft, 8 ft tall',
          'Height is measured from whichever is higher: the ground at the supports or the centerline of the road',
          'Landscape the base: shrubs at least 18" tall, extending 3 ft out on all sides' ] },
        { h: 'Banners and feather ("sail") signs', items: [
          'Allowed for nonresidential uses in nonresidential districts',
          '15-day display, up to 4 times a year, 30 days apart',
          'Freestanding: 1 per 75 ft of frontage, 6 ft tall, 32 sq ft, 5 ft from the lot line',
          'C-D district: wall-mounted only' ] },
        { h: 'Other temporary signs', items: [
          'A-frames (C-1, C-3, C-4, C-D): 6 sq ft per side, 4 ft tall, within 15 ft of the entrance, business hours only',
          'Real estate: 1 per frontage, 40 sq ft (commercial or subdivision) or 8 sq ft (other), 8 ft or 6 ft tall, 5 ft from the lot line, removed within 5 days of closing',
          'Construction: 16 sq ft (under 1 acre) or 32 sq ft, 8–10 ft tall, after the permit is issued' ] },
        { h: 'Not allowed', items: [ 'Electronic message signs, flashing or moving signs, portable reader boards', 'Permanent banners, balloons over 1 sq ft, roof signs, searchlights', 'Anything in the sight triangle, or blocking driveways, hydrants or drainage' ] },
      ],
    },
    smyrna: {
      name: 'Town of Smyrna', county: 'Rutherford', status: 'good',
      covers: 'Smyrna town limits.',
      contact: { office: 'Smyrna Planning & Codes, 315 S Lowry St', phone: '615-355-5706', web: 'https://www.townofsmyrna.org' },
      sources: [{ t: 'Town of Smyrna Sign Ordinance (2011) + sign permit checklist', u: 'https://townofsmyrna.org/Documents/Business/Construction Planning Zoning/Manuals Fees Guidelines/Sign_Ordinance_Revised_201.pdf' }],
      headline: 'Ground signs: at least 10 ft from the ROW, 4 ft tall max',
      install: [
        { h: 'Ground signs', items: [
          'At least 10 ft from the ROW (less only where the district\'s front setback is under 10 ft)',
          '4 ft tall max, or 7 ft if built into a brick, stone or wood feature or a landscaped berm',
          'Nonresidential: 1 ground or pole sign per street frontage' ] },
        { h: 'Corner sight triangle', items: [ 'Nothing between 2½ and 8 ft above road grade inside the triangle 75 ft back from the intersection' ] },
        { h: 'Temporary signs', items: [
          'Up to 5 per lot (banners and flags not counted). Not in the ROW. No lights',
          'Residential: 6 sq ft each. Nonresidential: 16 sq ft each. 12 ft tall max',
          'Banners and feather flags need a banner permit: $30, 30 days, extendable twice (90 days a year max)',
          'Commercial lots: up to 2 banners, 32 sq ft total. Residential: 1 banner, 6 sq ft' ] },
        { h: 'Not allowed', items: [ 'Portable signs, including A-frames', 'Flashing, animated or scrolling signs. Hand-tacked signs. Roof signs', 'Guy-wired signs' ] },
      ],
    },
    mtjuliet: {
      name: 'City of Mt. Juliet', county: 'Wilson', status: 'good',
      covers: 'Mt. Juliet city limits.',
      contact: { office: 'Mt. Juliet Planning Dept.', phone: '', web: 'https://www.mtjuliet-tn.gov' },
      sources: [{ t: 'Mt. Juliet Sign Regulations (via Zoneomics)', u: 'https://www.zoneomics.com/code/mount-juliet-TN/chapter_11' }],
      headline: 'Permanent: 2 ft from ROW or 8 ft from curb (whichever is more). Temporary: 10 ft from curb',
      install: [
        { h: 'Permanent ground signs', items: [
          'At least 2 ft from the ROW or private road, OR 8 ft from the edge of pavement or back of curb, whichever is greater',
          'Monument style only, on a base at least 12" high',
          'Not in utility or drainage easements without written approval',
          'Ground sign over 4 ft with footers may need a separate building permit' ] },
        { h: 'Temporary signs', items: [
          'At least 10 ft back from the curb, edge of pavement, shoulder or back of sidewalk (whichever is greater)',
          '30 consecutive days a year. Registration required (no fee)',
          'Real estate: residential 9 sq ft / 4 ft, commercial 20 sq ft / 8 ft. 10 ft from the curb and 2 ft from the ROW',
          'Non-commercial yard signs: 6 sq ft per face, 4 ft tall, 2 per lot' ] },
        { h: 'Corners', items: [ 'Keep signs out of the triangle measured 35 ft along each leg of the ROW at intersections' ] },
        { h: 'Not allowed', items: [ 'Feather, blade, swoop and teardrop flags', 'A-frames, sidewalk and sandwich-board signs', 'Banners (generally), inflatables, snipe signs, flashing, roof and off-site signs' ] },
      ],
    },
    fairview: {
      name: 'City of Fairview', county: 'Williamson', status: 'good',
      covers: 'Fairview city limits.',
      contact: { office: 'Fairview Planning & Codes', phone: '', web: 'https://www.fairview-tn.org' },
      sources: [{ t: 'Fairview Zoning Ordinance Article XI Sign Regulations (Ord. 2007-37)', u: 'https://www.fairview-tn.org/content/uploads/docs/article_11.pdf' }],
      headline: 'City streets: 10 ft from edge of pavement. State highways: 25 ft from centerline',
      install: [
        { h: 'Where signs can go (the "sign setback line")', items: [
          'City roads: 10 ft from the edge of pavement',
          'State highways where the ROW is unknown: 25 ft from the road centerline',
          'Freestanding signs: generally 10 ft tall max and a 10 ft setback. 200 ft apart along each street' ] },
        { h: 'Corners', items: [ 'Keep 3–10 ft above grade clear inside the triangle with 30 ft legs from the corner or entrance' ] },
        { h: 'Temporary signs', items: [
          'Temporary business sign: permit, 4 sq ft, 14 days per quarter, never in the ROW',
          'Banners: permit, 36 sq ft, 28 days per quarter, 1 per business',
          'A-frame directional signs: permit, 3 ft tall / 4 sq ft, Friday noon to Monday noon, not in medians or between sidewalk and curb',
          'For-sale signs: 6 sq ft (16 sq ft on 5+ acres)' ] },
        { h: 'Not allowed', items: [ 'Trailer and portable signs, inflatables, balloons, beacons', 'Signs on trees, fence posts, rocks or utility poles', 'Off-site commercial signs' ] },
      ],
    },
    gallatin: {
      name: 'City of Gallatin', county: 'Sumner', status: 'good',
      covers: 'Gallatin city limits. Based on the new Article 16 sign code (2026). Projects approved under the old Section 13.07 may differ.',
      contact: { office: 'Gallatin Planning Dept.', phone: '', web: 'https://gallatintn.gov/309/Signs' },
      sources: [{ t: 'Gallatin Zoning Ordinance Article 16 Signs (approved)', u: 'https://gallatintn.gov/DocumentCenter/View/12065/Gallatin-ZO_ART16-Signs---Approved' }],
      headline: 'Most ground signs: 5 ft from the property line. Large monuments: 10 ft',
      install: [
        { h: 'Monument signs', items: [
          'Small monument: 5 ft setback, 8 ft tall, 32 sq ft per side, 1 per lot per frontage',
          'Large monument: 10 ft setback, 12 ft tall, 64 sq ft per side',
          'No freestanding sign inside the 45° triangle at the side lot line' ] },
        { h: 'Temporary signs (no permit)', items: [
          '1 per lot, freestanding 8 sq ft per side, 5 ft tall, 5 ft from the property line',
          'Up to 30 consecutive days, 3 times a year',
          'Banners: wall-mounted only, 32 sq ft max',
          'Real estate: 1 extra temporary sign while listed, removed 3 days after sale',
          'Construction: up to 5, 32 sq ft per side, 8 ft tall, 5 ft setback',
          'Sidewalk sign: 1 per ground-floor storefront, 8 sq ft per side, 4 ft tall, leave 48" of sidewalk clear' ] },
        { h: 'Not allowed', items: [ 'Feather flags, pennants, wind signs, portable signs (other than sidewalk signs)', 'Inflatables, flashing or animated signs, vehicle and trailer signs', 'Signs that block drivers\' view at driveways, intersections or crosswalks' ] },
      ],
    },
    kingstonsprings: {
      name: 'Town of Kingston Springs', county: 'Cheatham', status: 'good',
      covers: 'Kingston Springs town limits.',
      contact: { office: 'City Planner', phone: '615-934-7833', web: 'https://kingstonsprings.net/planning-and-zoning' },
      sources: [{ t: 'Kingston Springs Municipal Code Title 14, Ch. 6 Sign Ordinance (via MTAS)', u: 'https://www.mtas.tennessee.edu/system/files/codes/Kingston_Springs-t14.pdf' }],
      headline: 'Ground and pole signs: at least 15 ft from the ROW',
      install: [
        { h: 'Ground / pole signs', items: [
          'Commercial: at least 15 ft from the ROW. 1 per street frontage, 40 sq ft',
          'Ground sign 4 ft tall max (7 ft if built into masonry, wood or a berm). Pole sign 30 ft max',
          'Residential civic signs: 15 ft from the ROW, 25 sq ft, 4 ft (7 ft integrated)' ] },
        { h: 'Corners', items: [ 'Keep 2½–10 ft above road grade clear inside the triangle 75 ft back from the intersection' ] },
        { h: 'Temporary signs', items: [
          'Permit required (except yard-sale and pointer signs)',
          '1 per 300 ft of frontage, 30 sq ft, 12 ft tall',
          'Special events 30 days. Sales 15 days. 90 days a year total per lot',
          '150 ft between temporary signs on a lot, and 50 ft from any permanent sign',
          'Banners must be fixed to the main building' ] },
        { h: 'Not allowed', items: [ 'Portable signs, including A-frames', 'Inflatables, balloons, flashing or animated signs, hand-tacked signs, roof signs' ] },
      ],
    },
    dickson: {
      name: 'City of Dickson', county: 'Dickson', status: 'good',
      covers: 'Dickson city limits.',
      contact: { office: 'Dickson Codes / Planning', phone: '', web: 'https://www.cityofdickson.com' },
      sources: [{ t: 'Dickson Municipal Sign Ordinance, Ord. 1475 (2020)', u: 'https://irp-cdn.multiscreensite.com/fc32ce20/files/uploaded/SIGN%20ORDINANCE%20REVISION%202020%20FINAL.pdf' }],
      headline: 'Setback depends on the zone: 5 ft (B-1, B-3 monuments) to 10 ft (residential)',
      install: [
        { h: 'Freestanding signs', items: [
          'Residential zones (churches etc.): 10 ft from the ROW, 10 ft tall',
          'B-1: 5 ft from the vehicular ROW, 20 ft tall. 13\'6" clearance over drives, 9 ft over walkways',
          'B-3/B-4 new developments: monument signs only, 6 ft tall, 32 sq ft, 5 ft from the ROW, landscaped' ] },
        { h: 'Corners', items: [ 'No signs in sight triangles: 35 ft (arterial), 25 ft (collector), 15 ft (minor street) from the intersection' ] },
        { h: 'Temporary signs', items: [
          'Real estate: 1 per frontage, 32 sq ft, unlit, removed 14 days after sale or lease (no permit)',
          'Special events: 2 per premises, removed 3 days after',
          'Temporary advertising: 2 per premises per year, 32 sq ft, one 14-day period',
          'Portable signs: B-3 grand openings only (14 days, 10 ft from the ROW, 25 ft from entrances)' ] },
        { h: 'Not allowed', items: [ 'Signs in the ROW or sight triangles', 'Snipe signs, signs on poles, trees or public property', 'Flashing or animated signs, festoons, vehicles parked as signs over 24 hrs' ] },
      ],
    },
    lavergne: {
      name: 'City of La Vergne', county: 'Rutherford', status: 'good',
      covers: 'La Vergne city limits. New zoning ordinance (Oct 2025).',
      contact: { office: 'La Vergne Planning Director', phone: '', web: 'https://www.lavergnetn.gov' },
      sources: [{ t: 'La Vergne Zoning Ordinance (2025-10-09), Ch. 11 Signs', u: 'https://www.lavergnetn.gov/DocumentCenter/View/5032/New-Zoning-Ordinance---2025-10-09' }],
      headline: 'Out of the ROW and sight triangles. Sign spot must be staked before the permit is issued',
      install: [
        { h: 'Placement', items: [
          'Not in the ROW, on trees or utility poles, or inside sight triangles',
          'Driveway sight triangle: 15 ft x 15 ft, kept clear from 2 to 10 ft high',
          'The sign location must be staked or chalk-lined for inspection BEFORE the permit is issued' ] },
        { h: 'Monument signs', items: [ 'Only at residential development entrances (and multi-tenant/residential developments in NCD): 100 sq ft, 10 ft tall, not in sight triangles' ] },
        { h: 'Temporary signs', items: [
          'Promotional banners: above a public entrance only, never freestanding. 12 sq ft, 60 days per event (grand opening, new management, closing)',
          'Real estate: 4 sq ft per side, 1 per road frontage, removed within 2 weeks of sale or rental',
          'Construction/marketing: 1 per development, 32 sq ft, 8 ft tall, after the building permit' ] },
        { h: 'Not allowed', items: [ 'Plastic A-frame signs', 'Moving or windblown signs (feather flags count), flashing signs, vehicle signs', 'Billboards and off-premises signs' ] },
      ],
    },
    murfreesboro: {
      name: 'City of Murfreesboro', county: 'Rutherford', status: 'partial',
      covers: 'Murfreesboro city limits.',
      contact: { office: 'Sign Administrator, 111 W Vine St', phone: '615-893-3750', web: 'https://www.murfreesborotn.gov/2005/Signs' },
      sources: [{ t: 'City of Murfreesboro Signs page and sign applications (City Code Ch. 25.2)', u: 'https://www.murfreesborotn.gov/2005/Signs' }],
      headline: 'Nothing in the ROW. Check the city\'s ROW map (yellow = ROW)',
      install: [
        { h: 'Placement', items: [
          'No permanent or temporary signs in the city ROW. Use the city GIS ROW map (yellow shading = ROW)',
          'Signs in the ROW are confiscated ($5 to get back a small sign, $25 for larger)',
          'New ground signs need an engineered site plan showing location, easements and property lines',
          'Off-site signs: at least 5 ft from the ROW and 10 ft from power lines. Projecting signs 10 ft from power lines' ] },
        { h: 'Temporary signs', items: [
          'No permit for most temporary signs. Max 3 per lot, with the property owner\'s permission',
          'Inflatables and downtown (CBD) banners need a permit' ] },
        { h: 'Still to confirm', items: [ 'Ground sign setback and height by district: not captured yet. Call the Sign Administrator or check City Code Ch. 25.2' ] },
      ],
    },
    nolensville: {
      name: 'Town of Nolensville', county: 'Williamson', status: 'partial',
      covers: 'Nolensville town limits.',
      contact: { office: 'Nolensville Planning Dept. (apply by email)', phone: '', web: 'https://nolensvilletn.gov/o/ton/page/sign-standards' },
      sources: [{ t: 'Nolensville Zoning Ordinance §7.1 Sign Standards (excerpt)', u: 'https://core-docs.s3.us-east-1.amazonaws.com/documents/asset/uploaded_file/5135/TON/4836287/Nolensville_Zoning_Ordinance_exempt_non_permit_signs_7.1.10.pdf' }],
      headline: 'Signs may NOT sit in the ROW or in the required zoning setback',
      install: [
        { h: 'Placement', items: [
          'No sign may be in or over the public ROW OR the required setback (except wall signs projecting 15" or less, blade signs and awning signs)',
          'No freestanding sign inside the 45° triangle at the side lot line, drawn from the front setback line',
          'Never attach flags, pennants or other attention-getters to a sign. Nothing on trees, rocks or utility poles' ] },
        { h: 'Not allowed', items: [ 'Electronic message boards and neon signs', 'Flashing, animated or moving signs. Changeable copy (except outdoor display cases)' ] },
        { h: 'Still to confirm', items: [ 'Temporary sign rules (§7.1.7) and monument sizes were not captured. Check with Planning before installing temporary signs' ] },
        { h: 'Permit', items: [ 'Permanent sign permit with a dimensioned sign plan. $50 plus $50 per sign' ] },
      ],
    },
    ashlandcity: {
      name: 'Town of Ashland City', county: 'Cheatham', status: 'partial',
      covers: 'Ashland City town limits.',
      contact: { office: 'Ashland City Building Codes / Code Enforcement', phone: '', web: 'https://www.ashlandcitytn.gov/building' },
      sources: [{ t: 'Ashland City Sign Ordinance #501, §20-105.1 (from a 2024 council packet)', u: 'https://mccmeetings.blob.core.usgovcloudapi.net/ashlandtn-pubu/MEET-Packet-92e9577ccbbb48e198d1b65bd13c5d72.pdf' }],
      headline: 'Ground signs: at least 10 ft from the ROW, 4 ft tall max',
      install: [
        { h: 'Commercial pole & ground signs', items: [
          'At least 10 ft from the ROW. One clause says pole signs need 20 ft, so use 20 ft for pole signs to be safe',
          'Ground sign 4 ft tall max (7 ft if built into masonry, wood or a landscaped berm). Pole sign 30 ft max',
          '1 per street frontage (a 2nd if frontage is over 250 ft, 100 ft apart). 50 sq ft max' ] },
        { h: 'Still to confirm', items: [ 'Temporary signs and the prohibited list were not captured. Call Codes before installing temporary signs' ] },
      ],
    },
    williamson: {
      name: 'Williamson County (unincorporated)', county: 'Williamson', status: 'partial',
      covers: 'College Grove and other unincorporated areas outside city limits.',
      contact: { office: 'Williamson County Planning / Codes', phone: '', web: 'http://williamsoncounty-tn.gov/398/Sign-Ordinance-Guidelines' },
      sources: [{ t: 'Williamson County Sign Ordinance Guidelines + Temporary Signs page', u: 'https://www.williamsoncounty-tn.gov/400/Temporary-Signs' }],
      headline: 'Nothing in or over the ROW. Permit for every permanent sign',
      install: [
        { h: 'Placement', items: [ 'No sign may sit in or project into the ROW. State routes need TDOT authorization', 'A permit is needed to put up, change or move any sign' ] },
        { h: 'Temporary signs', items: [
          'Commercial message on nonresidential property: 1 per lot, 25 sq ft, flat on the building or on a permitted ground sign, 30 days per 12 months',
          'Real estate, auction, political, garage sale, event signs: 5 per lot, 30 sq ft total, 16 sq ft max each, 6 ft tall, 60 days per 12 months' ] },
        { h: 'Not allowed', items: [ 'Flashing, fluttering, swinging, rotating or moving signs and pennants (feather flags count)' ] },
        { h: 'Still to confirm', items: [ 'Permanent ground sign setback and height (Zoning Ordinance Article 18) were not captured' ] },
      ],
    },
  },
};
