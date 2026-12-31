export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
  image: string;
  altText: string;
  href: string;
  displayOrder: number;
  isActive: boolean;
  subtitle?: string;
}

export const SHOP_CATEGORIES: StoreCategory[] = [
  {
    id: 'cat-regular-tshirts',
    name: 'Regular T-Shirts',
    slug: 'regular-tshirts',
    image: '/images/categories/regular-tshirts.webp',
    altText: 'Premium regular-fit 180 GSM round-neck cotton T-shirt with minimal chest print on light grey studio background',
    href: '/?category=regular-tshirts#shop',
    displayOrder: 1,
    isActive: true,
    subtitle: 'From ₹499',
  },
  {
    id: 'cat-oversized-tshirts',
    name: 'Oversized T-Shirts',
    slug: 'oversized-tshirts',
    image: '/images/categories/oversized-tshirts.webp',
    altText: 'Model wearing a heavyweight oversized streetwear cotton T-shirt with dropped shoulders and minimal graphic print',
    href: '/?category=oversized-tshirts#shop',
    displayOrder: 2,
    isActive: true,
    subtitle: 'From ₹699',
  },
  {
    id: 'cat-acid-wash-tshirts',
    name: 'Acid Wash T-Shirts',
    slug: 'acid-wash-tshirts',
    image: '/images/categories/acid-wash-tshirts.webp',
    altText: 'Charcoal-black 240 GSM heavyweight acid wash oversized T-shirt with vintage texture and bold back graphic',
    href: '/?category=acid-wash-tshirts#shop',
    displayOrder: 3,
    isActive: true,
    subtitle: 'From ₹999',
  },
  {
    id: 'cat-polo-tshirts',
    name: 'Polo T-Shirts',
    slug: 'polo-tshirts',
    image: '/images/categories/polo-tshirts.webp',
    altText: 'Navy-blue corporate pique polo T-shirt with structured collar, two-button placket, and small chest emblem',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20Polo%20T-Shirts.',
    displayOrder: 4,
    isActive: true,
    subtitle: 'Custom Collar',
  },
  {
    id: 'cat-jerseys',
    name: 'Jerseys',
    slug: 'jerseys',
    image: '/images/categories/jerseys.webp',
    altText: 'Vibrant royal-blue and black customized polyester sports jersey with printed number 27',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20Sports%20Jerseys.',
    displayOrder: 5,
    isActive: true,
    subtitle: 'Teams & Sports',
  },
  {
    id: 'cat-mugs',
    name: 'Mugs',
    slug: 'mugs',
    image: '/images/categories/mugs.webp',
    altText: 'Glossy white ceramic personalized coffee mug with colourful custom printed artwork and visible handle',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20printed%20Mugs.',
    displayOrder: 6,
    isActive: true,
    subtitle: 'Custom Print',
  },
  {
    id: 'cat-tote-bags',
    name: 'Tote Bags',
    slug: 'tote-bags',
    image: '/images/categories/tote-bags.webp',
    altText: 'Natural beige cotton canvas tote bag with minimal botanical line-art print and shoulder handles',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20Tote%20Bags.',
    displayOrder: 7,
    isActive: true,
    subtitle: 'Canvas Print',
  },
  {
    id: 'cat-mobile-cases',
    name: 'Mobile Cases',
    slug: 'mobile-cases',
    image: '/images/categories/mobile-cases.webp',
    altText: 'Three customized smartphone back cases with modern matte and glossy printed designs and camera cutouts',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20Mobile%20Cases.',
    displayOrder: 8,
    isActive: true,
    subtitle: 'Custom Covers',
  },
  {
    id: 'cat-corporate-gifts',
    name: 'Corporate Gifts',
    slug: 'corporate-gifts',
    image: '/images/categories/corporate-gifts.webp',
    altText: 'Corporate employee welcome gift box featuring notebook, metal bottle, pen, mug, and keychain',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20Corporate%20Gifts%20welcome%20kits.',
    displayOrder: 9,
    isActive: true,
    subtitle: 'Welcome Kits',
  },
  {
    id: 'cat-visiting-cards',
    name: 'Visiting Cards',
    slug: 'visiting-cards',
    image: '/images/categories/visiting-cards.webp',
    altText: 'Stack of thick matte-finish visiting cards in black, white, and magenta branding on light grey background',
    href: 'https://wa.me/919150234277?text=Hi%20AIEL!%20I%27d%20like%20to%20order%20custom%20Visiting%20Cards.',
    displayOrder: 10,
    isActive: true,
    subtitle: 'Matte Finish',
  },
];
