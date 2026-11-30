/* ============================================================
   products.js
   ------------------------------------------------------------
   This is the ONLY file that stores products.
   It builds one big JavaScript array called "products".
   Every product has: id, name, category, price, description,
   specs, images (5 links), and a few extra display fields.

   To use real photos later: replace the Picsum links with your
   own image paths, for example: "images/my-belt-1.jpg".
   ============================================================ */
(function () {
  "use strict";

  // Helper that makes a stable placeholder image URL.
  // The same seed always gives the same picture.
  function photo(seed, width, height) {
    return "https://picsum.photos/seed/" + encodeURIComponent(seed) + "/" + width + "/" + height;
  }

  // Category information. "slug" is the short name used in links and filters.
  const categories = [
    {
      slug: "leather-belts",
      name: "Leather Belts",
      blurb: "Full-grain leather, refined buckles and clean everyday profiles.",
      basePrice: 1890,
      step: 210,
      material: "Full-grain cow leather",
      size: "Adjustable 28-44 in",
      care: "Wipe with a soft dry cloth; condition occasionally.",
      warranty: "12 months",
      audience: "Men & Women",
      description: "The {name} is hand-cut from full-grain leather and finished with a refined buckle. It keeps its shape through daily wear while adding a quiet, polished edge to tailoring and denim."
    },
    {
      slug: "wallets",
      name: "Wallets",
      blurb: "Premium cow leather and horse leather bifolds, card holders and travel pieces.",
      basePrice: 2290,
      step: 260,
      material: "Premium cow or horse leather",
      size: "Compact everyday carry",
      care: "Keep dry; clean with a soft cloth.",
      warranty: "12 months",
      audience: "Men & Women",
      description: "The {name} keeps cards, notes and receipts organised in a slim silhouette. Careful stitching, thoughtful pockets and a supple leather hand-feel make it a premium everyday essential."
    },
    {
      slug: "watches",
      name: "Watches",
      blurb: "Automatic-inspired chronographs, minimalist dials and polished bracelets.",
      basePrice: 6490,
      step: 620,
      material: "Stainless steel, leather strap or coated glass",
      size: "Adjustable bracelet or strap",
      care: "Avoid prolonged water exposure; wipe with a soft cloth.",
      warranty: "24 months",
      audience: "Men & Women",
      description: "The {name} balances a precise-looking dial with a comfortable, well-finished case. Designed for office hours, dinners and weekends, it brings a discreet luxury accent to every outfit."
    },
    {
      slug: "jewellery",
      name: "Jewellery",
      blurb: "Understated chains, rings, earrings, bracelets and occasion pieces.",
      basePrice: 2990,
      step: 420,
      material: "Gold-tone and sterling silver finish",
      size: "Adjustable where applicable",
      care: "Store dry; avoid perfume, chlorine and abrasion.",
      warranty: "6 months",
      audience: "Women & Men",
      description: "The {name} is made for subtle shine rather than noise. Its carefully balanced shape catches the light beautifully and layers easily with both modern and classic wardrobes."
    },
    {
      slug: "shoes",
      name: "Shoes",
      blurb: "Leather formals, suede boots, loafers and elevated weekend sneakers.",
      basePrice: 5290,
      step: 510,
      material: "Premium leather or suede upper",
      size: "EU 39-45",
      care: "Brush gently, air dry and use a shoe tree.",
      warranty: "6 months",
      audience: "Men & Women",
      description: "The {name} pairs a premium upper with a cushioned footbed and a confident, versatile profile. It is built to look sharp at events and feel easy through a full day."
    },
    {
      slug: "sunglasses",
      name: "Sunglasses",
      blurb: "Polarised lenses, sculpted acetate frames and lightweight metal details.",
      basePrice: 2490,
      step: 260,
      material: "Acetate or metal frame with UV400 lenses",
      size: "Standard adult fit",
      care: "Clean only with a microfibre cloth.",
      warranty: "12 months",
      audience: "Men & Women",
      description: "The {name} combines a comfortable frame with UV-protective lenses and a clean luxury silhouette. The result is an easy finishing piece for bright city days and long weekends."
    },
    {
      slug: "perfumes",
      name: "Perfumes",
      blurb: "Premium eau de parfum blends from bright citrus to deep oud and amber.",
      basePrice: 3990,
      step: 430,
      material: "Eau de parfum in a glass flacon",
      size: "50 ml / 100 ml",
      care: "Store away from heat and direct sunlight.",
      warranty: "Sealed authenticity guarantee",
      audience: "Men & Women",
      description: "The {name} opens with a refined first impression and settles into a warm, memorable dry-down. A premium scent designed for signature wear, gifting and special evenings."
    },
    {
      slug: "socks",
      name: "Socks",
      blurb: "Mercerised cotton, bamboo silk, merino and cashmere-blend comfort.",
      basePrice: 590,
      step: 90,
      material: "Mercerised cotton / bamboo / merino blends",
      size: "UK 6-11",
      care: "Machine wash cold; air dry.",
      warranty: "30-day comfort promise",
      audience: "Men & Women",
      description: "The {name} uses a soft, breathable knit with a smooth toe seam and a stay-put fit. Small details, premium fibres and neat packaging make an everyday essential feel considered."
    },
    {
      slug: "punjabis",
      name: "Punjabis",
      blurb: "Premium cotton, linen and silk-blend Punjabis for festive occasions.",
      basePrice: 4290,
      step: 390,
      material: "Cotton, linen and silk-blend fabric",
      size: "S, M, L, XL, XXL",
      care: "Gentle wash or dry clean; warm iron inside out.",
      warranty: "30-day size exchange",
      audience: "Men",
      description: "The {name} brings a graceful drape, careful tailoring and refined texture to celebrations and formal gatherings. A modern premium Punjabi that feels as good as it looks."
    },
    {
      slug: "water-bottles",
      name: "Water Bottles",
      blurb: "Insulated steel, glass and premium everyday hydration bottles.",
      basePrice: 1290,
      step: 150,
      material: "BPA-free steel or borosilicate glass",
      size: "500-750 ml",
      care: "Wash with mild soap; do not microwave.",
      warranty: "12 months",
      audience: "Unisex",
      description: "The {name} keeps hydration close without sacrificing style. A clean silhouette, dependable closure and premium finish make it equally at home on a desk, in a car or at the gym."
    },
    {
      slug: "gym-accessories",
      name: "Gym Accessories",
      blurb: "Gloves, thermal inner, lifting support, towels, shakers and recovery gear.",
      basePrice: 790,
      step: 180,
      material: "Neoprene, technical knit and performance fabric",
      size: "Sizes S-XXL / adjustable",
      care: "Air dry after use; hand wash when needed.",
      warranty: "6 months",
      audience: "Men & Women",
      description: "The {name} is part of the complete Vellora gym kit. It focuses on comfort, grip and dependable support so you can train with fewer distractions and better recovery."
    }
  ];

  // Add a numbered label and a cover image to each category.
  categories.forEach(function (category, index) {
    category.number = String(index + 1).padStart(2, "0");
    category.image = photo("vellora-cover-" + category.slug, 900, 700);
  });

  // 12 sample names per category; Gym Accessories has 15.
  const productNames = {
    "leather-belts": [
      "Heritage Full-Grain Belt", "Cognac Dress Belt", "Onyx Reversible Belt",
      "Milano Brushed Buckle Belt", "Saddle Stitch Casual Belt", "Executive Tan Belt",
      "Woven Leather Belt", "Matte Black Signature Belt", "Vintage Brass Belt",
      "Slim Contour Belt", "Double Loop Oxford Belt", "Textured Explorer Belt"
    ],
    "wallets": [
      "Milano Cow Leather Bifold", "Horse Leather Card Holder", "Heritage Zip Wallet",
      "Slim RFID Bifold", "Oxford Coin Wallet", "Cognac Long Wallet",
      "Onyx Money Clip Wallet", "Travel Passport Wallet", "Hand-Stitched Trifold",
      "Minimalist Front Pocket Wallet", "Vintage Horse Leather Wallet", "Executive Magnetic Wallet"
    ],
    "watches": [
      "Aurelia Chronograph", "Noir Automatic", "Meridian Minimal Dial",
      "Atlas Steel Bracelet", "Legacy Leather Strap", "Monte Carlo Moonphase",
      "Ember Rose Gold", "Regent Mesh Watch", "Summit Field Watch",
      "Solstice Slim Dress Watch", "Harbour Dive Watch", "Graphite Smart Classic"
    ],
    "jewellery": [
      "Solstice Gold Chain", "Noir Cufflinks Set", "Luna Pendant",
      "Onyx Signet Ring", "Heritage Bracelet", "Pearl Drop Earrings",
      "Minimal Stack Rings", "Zircon Tennis Bracelet", "Eclipse Stud Earrings",
      "Rose Gold Neckpiece", "Sterling Silver Brooch", "Midnight Gemstone Ring"
    ],
    "shoes": [
      "Oxford Calfskin Derby", "Milano Leather Loafer", "Suede Chelsea Boot",
      "Executive Brogue", "Onyx Formal Slip-On", "Cognac Monk Strap",
      "Weekend Leather Sneaker", "Heritage Chukka Boot", "Cap-Toe Dress Shoe",
      "Soft Nubuck Moccasin", "Raven High-Top Sneaker", "Artisan Leather Sandal"
    ],
    "sunglasses": [
      "Riviera Aviator", "Noir Square Frame", "Monaco Polarised",
      "Solstice Round Metal", "Carbon Wayfarer", "Heritage Tortoise",
      "Ember Cat-Eye", "Atlantic Sport Wrap", "Obsidian Clubmaster",
      "Meridian Clear Lens", "Vintage Gold Aviator", "Matte Rimless Shades"
    ],
    "perfumes": [
      "Amber Noir Eau de Parfum", "Oud Royale Intense", "Velvet Iris Elixir",
      "Citrus Monarch EDT", "Midnight Sandalwood", "Rose Absolute Perfume",
      "Leather & Tobacco Mist", "White Musk Signature", "Coastal Bergamot",
      "Spiced Vanilla Reserve", "Jasmine Noir", "Cedar Reserve Parfum"
    ],
    "socks": [
      "Mercerised Cotton Crew", "Ribbed Dress Socks", "Bamboo Silk Ankle Socks",
      "Cashmere Blend Lounge Socks", "No-Show Grip Socks", "Heritage Argyle Socks",
      "Merino Travel Socks", "Executive Mid-Calf Pack", "Textured Golf Socks",
      "Thermal Winter Socks", "Breathable Liner Socks", "Premium Gift Box Socks"
    ],
    "punjabis": [
      "Royal Cotton Panjabi", "Embroidered Ivory Punjabi", "Heritage Silk Blend Punjabi",
      "Midnight Linen Punjabi", "Handloom Festive Punjabi", "Regal Mandarin Punjabi",
      "Minimal Cotton Punjabi", "Gold Thread Wedding Punjabi", "Textured Jacquard Punjabi",
      "Pastel Summer Punjabi", "Classic Black Punjabi", "Artisan Kurta Punjabi"
    ],
    "water-bottles": [
      "Aurelia Insulated Flask", "Onyx Steel Bottle", "Meridian Glass Bottle",
      "Summit Sports Bottle", "Copper Infusion Bottle", "Vacuum Travel Tumbler",
      "Slim Desk Bottle", "Bamboo Cap Flask", "Hydration Tracker Bottle",
      "Matte Black Thermos", "Luxe Gift Flask", "Foldable Adventure Bottle"
    ],
    "gym-accessories": [
      "Power Grip Training Gloves", "Thermal Compression Inner", "Neoprene Lifting Belt",
      "Gym Duffel Bag", "Microfibre Sweat Towel", "Wrist Support Wraps",
      "Resistance Band Set", "Shaker Bottle Pro", "Ankle Support Sleeve",
      "Jump Rope Speed Pro", "Knee Compression Sleeve", "Recovery Massage Ball",
      "Thermal Base Layer Top", "Anti-Slip Lifting Straps", "Premium Gym Socks Pack"
    ]
  };

  // Extra grouping used only by gym.html.
  const gymGroups = [
    "Gloves", "Thermal Inner", "Belts & Support", "Bags", "Towels",
    "Wraps & Support", "Training", "Hydration", "Support", "Cardio",
    "Support", "Recovery", "Thermal Inner", "Gloves", "Training"
  ];

  const colours = [
    "Onyx Black", "Cognac Brown", "Deep Espresso", "Ivory Cream", "Midnight Navy",
    "Rose Gold", "Graphite", "Vintage Tan", "Champagne Gold", "Olive Green"
  ];

  const finishes = [
    "a matte finish", "a brushed finish", "a polished finish",
    "a hand-stitched finish", "a softly textured finish"
  ];

  // Build the specification table values for one product.
  function makeSpecs(category, name, index, categoryIndex) {
    let material = category.material;

    // Wallets explicitly show the two leather types requested.
    if (category.slug === "wallets") {
      material = index % 2 === 0 ? "Premium cow leather" : "Premium horse leather";
    }

    const specs = {
      "Material": material,
      "Colour": colours[(categoryIndex + index) % colours.length],
      "Size / Fit": category.size,
      "Best for": category.audience,
      "In the box": "1 x " + name + ", Vellora gift box, care card",
      "Care": category.care,
      "Warranty": category.warranty,
      "Product code": "VL-" + category.slug.slice(0, 3).toUpperCase() + "-" + String(index + 1).padStart(2, "0")
    };

    if (category.slug === "perfumes") {
      specs["Fragrance family"] = index % 2 === 0 ? "Warm amber / woody" : "Fresh floral / citrus";
    }
    if (category.slug === "gym-accessories") {
      specs["Training use"] = gymGroups[index] || "General training";
    }
    return specs;
  }

  const products = [];

  // Loop through categories and names to create the full product array.
  categories.forEach(function (category, categoryIndex) {
    const names = productNames[category.slug] || [];

    names.forEach(function (name, index) {
      const id = category.slug + "-" + String(index + 1).padStart(2, "0");
      const rawPrice = category.basePrice + (index * category.step) + ((index % 4) * 125);
      const price = Math.round(rawPrice / 10) * 10;
      const oldPrice = Math.round((price * 1.18) / 10) * 10;
      const seedBase = "vellora-" + category.slug + "-" + (index + 1);

      // Exactly five replaceable photo links for every product.
      const images = Array.from({ length: 5 }, function (_, photoIndex) {
        return photo(seedBase + "-view-" + (photoIndex + 1), 900, 1100);
      });

      const description = category.description.replace(/\{name\}/g, name) +
        " Finished with " + finishes[(categoryIndex + index) % finishes.length] +
        " and presented in Vellora signature packaging.";

      const stockSeed = (index * 7 + categoryIndex * 5) % 45;
      const stock = stockSeed === 0 ? 0 : (stockSeed < 6 ? stockSeed + 2 : stockSeed + 8);
      const specs = makeSpecs(category, name, index, categoryIndex);

      products.push({
        id: id,
        sku: specs["Product code"],
        name: name,
        category: category.slug,
        categoryName: category.name,
        price: price,
        oldPrice: oldPrice,
        stock: stock,
        status: stock === 0 ? "out-of-stock" : "active",
        description: description,
        specs: specs,
        images: images,
        rating: (4.2 + ((index * 3 + categoryIndex * 2) % 8) / 10).toFixed(1),
        reviews: 24 + ((index * 17 + categoryIndex * 11) % 220),
        badge: index === 0 ? "New Arrival" : (index % 5 === 0 ? "Bestseller" : ""),
        featured: index === 0 || (index === 6 && categoryIndex % 2 === 0),
        gymGroup: category.slug === "gym-accessories" ? (gymGroups[index] || "Training") : ""
      });
    });
  });

  // Preserve pristine defaults so the Admin Panel can reset anytime.
  window.VELLORA_DEFAULT_CATEGORIES = JSON.parse(JSON.stringify(categories));
  window.VELLORA_DEFAULT_PRODUCTS = JSON.parse(JSON.stringify(products));

  // Sync with Admin Panel overrides saved in localStorage (if any).
  function readSavedArray(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (error) {
      return fallback;
    }
  }

  const activeCategories = readSavedArray("vellora_admin_categories_v1", categories);
  const activeProducts = readSavedArray("vellora_admin_products_v1", products);

  // Expose the data to every page. No fetch(), server or module is needed.
  window.VELLORA_CATEGORIES = activeCategories;
  window.VELLORA_PRODUCTS = activeProducts;
  window.products = activeProducts; // beginner-friendly alias to the same array
})();
