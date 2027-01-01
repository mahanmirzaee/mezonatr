/**
 * Brand landing pages registry.
 *
 * One entry per house with a meaningful presence in the catalog
 * (≥3 products). `catalogNames` lists the exact `brand` strings used
 * in the catalog for that house — a couple of houses appear under two
 * spellings in the data (شانل/شنل، جورجیو آرمانی/امپریو آرمانی) and
 * their page gathers both. Brands below the threshold keep the plain
 * /products filter only and have no page here.
 */
export interface BrandPageInfo {
  /** URL slug: /brands/<slug> */
  slug: string;
  /** Display name (Persian), as used in titles and headings. */
  nameFa: string;
  /** Latin display name, used in the /brands card band fallback. */
  nameEn: string;
  /**
   * Self-hosted brand logo (the house's real wordmark/crest — from
   * Wikimedia Commons or the brand's official assets — recolored to
   * the site's gold) under apps/web/public/brands/. Every house in
   * this registry has one.
   */
  logo?: string;
  /** True for wide wordmarks. Stacked/square marks (false) render
   *  taller: on /brands cards via .brand-card-logo-tall and on the
   *  homepage pills via .brand-pill-logo-tall — every house with a
   *  logo file shows it in both places. */
  logoWide?: boolean;
  /** Exact catalog `brand` values belonging to this house. */
  catalogNames: string[];
  /** Short luxury intro shown on the brand page (2–4 sentences). */
  intro: string;
}

export const BRAND_PAGES: BrandPageInfo[] = [
  {
    slug: 'dior',
    nameFa: 'دیور',
    nameEn: 'Dior',
    logo: '/brands/dior.svg',
    logoWide: true,
    catalogNames: ['دیور'],
    intro:
      'دیور از آن نام‌هایی است که دنیای عطر بدون آن معنای دیگری داشت؛ خانه‌ای که ظرافت پاریسی را با جسارت مدرن آشتی داده است. از ساواجِ تازه و سرکش تا هوم اینتنسِ پودری و جادورِ درخشان، هر ساخته‌ی دیور امضایی روشن و بی‌اشتباه دارد. در این صفحه، گزیده‌ای از محبوب‌ترین عطرهای دیور در مزون عطر را می‌بینید.',
  },
  {
    slug: 'chanel',
    nameFa: 'شانل',
    nameEn: 'Chanel',
    logo: '/brands/chanel.svg',
    logoWide: true,
    catalogNames: ['شانل', 'شنل'],
    intro:
      'شانل یعنی وقار بی‌زمان؛ خانه‌ای که سادگی شیک را به قانون طلایی زیبایی بدل کرد. کوکو مادمازل با درخشش مرکباتی و قلب رز و یاس، و بلو شنل با عمق چوبی و تمیزش، دو چهره‌ی متفاوت از یک امضای واحدند: بی‌نقص، متعادل و همیشه مدرن. گزیده‌ی عطرهای شانل در مزون عطر پیش روی شماست.',
  },
  {
    slug: 'yves-saint-laurent',
    nameFa: 'ایو سن لورن',
    nameEn: 'Yves Saint Laurent',
    logo: '/brands/yves-saint-laurent.svg',
    logoWide: true,
    catalogNames: ['ایو سن لورن'],
    intro:
      'ایو سن لورن روح پاریس شبانه است؛ جسور، درخشان و کمی سرکش. از بلک اوپیومِ شیرین و اعتیادآور تا لیبرِ گلی و آزاد، عطرهای این خانه برای کسانی ساخته شده‌اند که حضورشان باید به چشم بیاید. در این صفحه منتخبی از عطرهای ایو سن لورن را در مزون عطر می‌بینید.',
  },
  {
    slug: 'tom-ford',
    nameFa: 'تام فورد',
    nameEn: 'Tom Ford',
    logo: '/brands/tom-ford.svg',
    logoWide: true,
    catalogNames: ['تام فورد'],
    intro:
      'تام فورد عطر را مثل یک صحنه‌ی سینمایی می‌سازد: پررنگ، حسی و بی‌پروا. چرم‌های عمیق توسکان لدر و امبر لدر، تاریکی اغواگر بلک ارکید و شیرینی جسورانه‌ی لاست چری، چهره‌های گوناگون یک جهان لوکس و بی‌تعارف‌اند. گزیده‌ی عطرهای تام فورد در مزون عطر اینجاست.',
  },
  {
    slug: 'parfums-de-marly',
    nameFa: 'پارفومز د مارلی',
    nameEn: 'Parfums de Marly',
    logo: '/brands/parfums-de-marly.svg',
    logoWide: false,
    catalogNames: ['پارفومز د مارلی'],
    intro:
      'پارفومز د مارلی شکوه دربار فرانسه‌ی سده‌ی هجدهم را به شیشه‌های امروزی آورده است؛ عطرهایی اشرافی، پرقدرت و ماندگار. لیتون با گرمای وانیلی و ادویه‌ای، دلینا با باغی از رز و لیچی، و پگاسوس با بادام و چوب صندل، هر یک روایتی از همان شکوه کلاسیک‌اند. منتخب عطرهای این خانه‌ی نیش را در مزون عطر ببینید.',
  },
  {
    slug: 'bvlgari',
    nameFa: 'بولگاری',
    nameEn: 'Bvlgari',
    logo: '/brands/bvlgari.svg',
    logoWide: true,
    catalogNames: ['بولگاری'],
    intro:
      'بولگاری، جواهرساز بزرگ ایتالیایی، همان دقت و درخشش سنگ‌های قیمتی را به عطرهایش آورده است. تایگار با طراوت مرکباتی و عمق چوبی، آکوا پور هوم با حس خنک دریا و اومنیا با لطافت گلی‌اش، چهره‌های روشن و شفاف این خانه‌اند. گزیده‌ی عطرهای بولگاری در مزون عطر پیش روی شماست.',
  },
  {
    slug: 'versace',
    nameFa: 'ورساچه',
    nameEn: 'Versace',
    logo: '/brands/versace.svg',
    logoWide: true,
    catalogNames: ['ورساچه'],
    intro:
      'ورساچه یعنی شور مدیترانه‌ای و زرق‌وبرق بی‌پروا؛ عطرهایی که برای دیده‌شدن ساخته شده‌اند. اروس با نعناع و سیب سبزش انرژی خالص است، دیلان بلو تمیزی مدرن یک آقای خوش‌پوش را دارد و کریستال نویر گرمایی شرقی و مرموز. منتخب عطرهای ورساچه را در مزون عطر ببینید.',
  },
  {
    slug: 'carolina-herrera',
    nameFa: 'کارولینا هررا',
    nameEn: 'Carolina Herrera',
    logo: '/brands/carolina-herrera.svg',
    logoWide: true,
    catalogNames: ['کارولینا هررا'],
    intro:
      'کارولینا هررا ظرافت نیویورکی را با شور لاتین در هم آمیخته است. گود گرل با کفش پاشنه‌بلند نمادینش شیرینی وانیلی و جسارت زنانه را یک‌جا دارد و بد بوی، روی تاریک و ادویه‌ای همان جهان است. در این صفحه گزیده‌ی عطرهای کارولینا هررا را در مزون عطر می‌بینید.',
  },
  {
    slug: 'davidoff',
    nameFa: 'دیویدوف',
    nameEn: 'Davidoff',
    logo: '/brands/davidoff.svg',
    logoWide: true,
    catalogNames: ['دیویدوف'],
    intro:
      'دیویدوف با کول واتر، خنکی اقیانوس را به یکی از ماندگارترین امضاهای دنیای عطر بدل کرد. ساخته‌های این خانه‌ی سوئیسی از طراوت آبی و مرکباتی تا گرمای شرقی زینو، همراه روزهای پرتحرک و استایل بی‌تکلف‌اند. گزیده‌ی عطرهای دیویدوف در مزون عطر اینجاست.',
  },
  {
    slug: 'creed',
    nameFa: 'کرید',
    nameEn: 'Creed',
    logo: '/brands/creed.svg',
    logoWide: true,
    catalogNames: ['کرید'],
    intro:
      'کرید خانه‌ای با بیش از دو سده پیشینه است که عطر را همچنان هنری دست‌ساز و اشرافی می‌داند. اونتوس با آناناس دودی و چوب توسش به نماد موفقیت بدل شد و سیلور مانتین واتر و گرین آیریش تویید، چهره‌های خنک و سبز همان امضاست. منتخب عطرهای کرید را در مزون عطر ببینید.',
  },
  {
    slug: 'amouage',
    nameFa: 'آمواج',
    nameEn: 'Amouage',
    logo: '/brands/amouage.svg',
    logoWide: false,
    catalogNames: ['آمواج'],
    intro:
      'آمواج از عمان می‌آید و عطر را به شکوه شرقی‌اش بازگردانده است؛ غلیظ، لایه‌لایه و پر از کندر و کهربا. اینترلود با دود و ادویه‌اش تیره و عمیق است، هانر باغی از گل‌های سفید و گایدنس ۴۶ گرمایی گلی و میوه‌ای دارد. گزیده‌ی عطرهای آمواج در مزون عطر پیش روی شماست.',
  },
  {
    slug: 'paco-rabanne',
    nameFa: 'پاکو رابان',
    nameEn: 'Paco Rabanne',
    logo: '/brands/paco-rabanne.svg',
    logoWide: true,
    catalogNames: ['پاکو رابان'],
    intro:
      'پاکو رابان همیشه یک قدم جلوتر از زمانه حرکت کرده است؛ عطرهایی پر سر و صدا، پرانرژی و فراموش‌نشدنی. وان میلیون با طلاییِ ادویه‌ای‌اش، اینویکتوس با خنکی پیروزمندانه‌اش و المپیا با نمک و وانیل، امضاهای این خانه‌ی جسورند. منتخب عطرهای پاکو رابان را در مزون عطر ببینید.',
  },
  {
    slug: 'dunhill',
    nameFa: 'دانهیل',
    nameEn: 'Dunhill',
    logo: '/brands/dunhill.svg',
    logoWide: false,
    catalogNames: ['دانهیل'],
    intro:
      'دانهیل یعنی وقار جنتلمن بریتانیایی؛ بی‌ادعا، دقیق و خوش‌دوخت مثل کت‌وشلوارهای لندن. از ادیشنِ ادویه‌ای و کلاسیک تا دیزایر بلوِ خنک و تازه، عطرهای این خانه برای مردی ساخته شده‌اند که به جزئیات اهمیت می‌دهد. گزیده‌ی عطرهای دانهیل در مزون عطر اینجاست.',
  },
  {
    slug: 'armani',
    nameFa: 'آرمانی',
    nameEn: 'Armani',
    logo: '/brands/armani.svg',
    logoWide: true,
    catalogNames: ['جورجیو آرمانی', 'امپریو آرمانی'],
    intro:
      'آرمانی استاد سادگی لوکس ایتالیایی است؛ هیچ‌چیز اضافه، همه‌چیز سر جای خودش. آکوا دی جیو خنکی مدیترانه را جاودانه کرد، سی شور میوه‌ای و مدرن زن امروزی است و مای وی باغی از گل‌های سفید و روشن. گزیده‌ی عطرهای جورجیو آرمانی و امپریو آرمانی را در مزون عطر ببینید.',
  },
  {
    slug: 'casamorati',
    nameFa: 'کازاموراتی',
    nameEn: 'Casamorati',
    logo: '/brands/casamorati.svg',
    logoWide: false,
    catalogNames: ['کازاموراتی'],
    intro:
      'کازاموراتی، خط وینتیج خانه‌ی نیش زرژوف، عطرسازی ایتالیای اواخر سده‌ی نوزدهم را با همان شکوه قدیمی زنده کرده است. مفیستو با مرکبات و اسطوخودوسش تمیزی کلاسیک ایتالیایی است و لیرا شیرینی وانیلی و کاراملیِ یک دسر اشرافی را دارد. منتخب عطرهای کازاموراتی در مزون عطر پیش روی شماست.',
  },
  {
    slug: 'victorias-secret',
    nameFa: 'ویکتوریا سکرت',
    nameEn: "Victoria's Secret",
    logo: '/brands/victorias-secret.svg',
    logoWide: true,
    catalogNames: ['ویکتوریا سکرت'],
    intro:
      'ویکتوریا سکرت دنیای عطر را شاد، میوه‌ای و پر از انرژی می‌بیند. بامبشل با میوه‌ی شور و گل صدتومانی‌اش شادابی خالص است و تیز لطافت گلی و جوانانه دارد. اگر عطری سبک، روزانه و سرزنده می‌خواهید، گزیده‌ی ویکتوریا سکرت در مزون عطر را ببینید.',
  },
  {
    slug: 'gucci',
    nameFa: 'گوچی',
    nameEn: 'Gucci',
    logo: '/brands/gucci.svg',
    logoWide: false,
    catalogNames: ['گوچی'],
    intro:
      'گوچی در عطرهایش همان باغ پرگل و خیال‌انگیز دنیای مدش را می‌سازد. بلوم و فلورا دو روایت از گل‌های سفید و بهاری‌اند و گیلتی مردانه چوبی و مدرن، چهره‌ی امروزی آقای گوچی است. گزیده‌ی عطرهای گوچی در مزون عطر پیش روی شماست.',
  },
  {
    slug: 'mugler',
    nameFa: 'موگلر',
    nameEn: 'Mugler',
    logo: '/brands/mugler.svg',
    logoWide: true,
    catalogNames: ['موگلر'],
    intro:
      'موگلر هیچ‌وقت راه میانه را انتخاب نکرده است؛ یا عاشقش می‌شوید یا فراموشش نمی‌کنید. آنجل با شیرینی گورماندش یک سبک تازه آفرید و الین با یاس و کهربایش حضوری مغناطیسی و دیگرجهانی دارد. منتخب عطرهای موگلر را در مزون عطر ببینید.',
  },
  {
    slug: 'lacoste',
    nameFa: 'لاگوست',
    nameEn: 'Lacoste',
    logo: '/brands/lacoste.svg',
    logoWide: true,
    catalogNames: ['لاگوست'],
    intro:
      'لاگوست روح ورزشی شیک فرانسوی است؛ راحت، تمیز و همیشه آراسته، مثل پولوشرت نمادینش. از قرمز ادویه‌ای مجموعه‌ی L.12.12 تا اسنشیالِ سبز و چوبی، عطرهای این خانه همراه سبک و بی‌دردسر روزهای فعال‌اند. گزیده‌ی عطرهای لاگوست در مزون عطر اینجاست.',
  },
];

/** The brand page a catalog `brand` string belongs to, if any. */
export function brandPageFor(catalogBrand: string): BrandPageInfo | undefined {
  return BRAND_PAGES.find((brand) => brand.catalogNames.includes(catalogBrand));
}

export function brandPageBySlug(slug: string): BrandPageInfo | undefined {
  return BRAND_PAGES.find((brand) => brand.slug === slug);
}
