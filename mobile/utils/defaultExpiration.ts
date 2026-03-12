// utils/defaultExpiration.ts

export function guessShelfLifeDays(rawName: string): number | null {
  const name = rawName.trim().toLowerCase();
  if (!name) return null;

  const rules: Array<{ match: RegExp; days: number }> = [
  // Shelf-stable beverages and canned goods
  { match: /\bcoconut milk\b/, days: 365 },
  { match: /\bcanned tuna\b|\bcanned salmon\b|\bcanned chicken\b|\bcanned sardines?\b|\bcanned anchov(y|ies)\b/, days: 730 },
  { match: /\bcanned beans?\b|\bcanned tomatoes?\b|\bcanned corn\b|\bcanned peas?\b|\bcanned soup\b|\bcanned broth\b|\bcanned stock\b/, days: 730 },
  { match: /\bcanned fruit\b|\bcanned peaches?\b|\bcanned pears?\b|\bcanned pineapple\b/, days: 730 },

  // Refrigerated milk and dairy alternatives
  { match: /\boat milk\b|\bsoy milk\b|\balmond milk\b|\bcashew milk\b|\brice milk\b/, days: 10 },
  { match: /\bmilk\b|\bdairy milk\b|\bwhole milk\b|\bskim milk\b|\b2% milk\b/, days: 7 },
  { match: /\bbuttermilk\b/, days: 14 },
  { match: /\bhalf[- ]and[- ]half\b|\bheavy cream\b|\bwhipping cream\b/, days: 10 },

  // Fresh meat and seafood
  { match: /\bdeli (meat|turkey|ham|chicken|roast beef)\b|\bcold cuts?\b/, days: 5 },
  { match: /\bchicken\b|\braw chicken\b|\bchicken breast\b|\bchicken thigh(s)?\b|\bchicken drumstick(s)?\b|\bwhole chicken\b/, days: 2 },
  { match: /\bturkey\b|\braw turkey\b|\bturkey breast\b|\bground turkey\b/, days: 2 },
  { match: /\bground (beef|turkey|pork|chicken|lamb)\b/, days: 2 },
  { match: /\braw beef\b|\bbeef\b|\bsteak\b|\broast\b|\bbrisket\b|\bshort ribs?\b/, days: 3 },
  { match: /\braw pork\b|\bpork\b|\bpork chop(s)?\b|\bpork loin\b|\bpork shoulder\b/, days: 3 },
  { match: /\blamb\b|\blamb chop(s)?\b/, days: 3 },
  { match: /\bsausage\b|\bbacon\b|\bchorizo\b|\bhot dog(s)?\b/, days: 7 },
  { match: /\bham\b/, days: 7 },
  { match: /\bfish\b|\bsalmon\b|\btuna\b|\btilapia\b|\bcod\b|\bhalibut\b|\btrout\b|\bmahi[- ]?mahi\b|\bcatfish\b/, days: 2 },
  { match: /\bshrimp\b|\bcrab\b|\blobster\b|\bscallop(s)?\b|\bmussel(s)?\b|\bclam(s)?\b|\boyster(s)?\b/, days: 2 },

  // Refrigerated prepared proteins and substitutes
  { match: /\btofu\b|\btempeh\b|\bseitan\b/, days: 7 },
  { match: /\bveggie burger(s)?\b|\bplant[- ]based meat\b|\bimpossible meat\b|\bbeyond meat\b/, days: 7 },
  { match: /\brotisserie chicken\b|\bcooked chicken\b|\bcooked turkey\b|\bcooked beef\b|\bcooked pork\b/, days: 4 },

  // Dairy and eggs
  { match: /\byogurt\b|\bgreek yogurt\b/, days: 14 },
  { match: /\bkefir\b|\bcottage cheese\b/, days: 10 },
  { match: /\bcream cheese\b|\bsour cream\b/, days: 14 },
  { match: /\bricotta\b/, days: 7 },
  { match: /\bfresh mozzarella\b/, days: 7 },
  { match: /\bcheese\b|\bmozzarella\b|\bcheddar\b|\bparmesan\b|\bfeta\b|\bgoat cheese\b|\bswiss\b|\bprovolone\b|\bmonterey jack\b|\bpepper jack\b/, days: 21 },
  { match: /\bbutter\b|\bmargarine\b/, days: 30 },
  { match: /\begg(s)?\b/, days: 21 },
  { match: /\begg whites?\b/, days: 7 },

  // Bakery and tortillas
  { match: /\bbread\b|\btoast\b|\bbun(s)?\b|\broll(s)?\b/, days: 5 },
  { match: /\bbagel(s)?\b|\benglish muffin(s)?\b|\bcroissant(s)?\b|\bmuffin(s)?\b/, days: 6 },
  { match: /\btortilla(s)?\b|\bwrap(s)?\b|\bpita\b|\bnaan\b|\bflatbread\b/, days: 14 },
  { match: /\bcake\b|\bcupcake(s)?\b|\bbrownie(s)?\b/, days: 4 },
  { match: /\bpie\b/, days: 4 },

  // Leafy greens
  { match: /\blettuce\b|\bromaine\b|\biceberg\b|\bsalad\b|\bmixed greens?\b|\bspring mix\b/, days: 5 },
  { match: /\bspinach\b|\barugula\b|\bkale\b|\bswiss chard\b/, days: 5 },
  { match: /\bcabbage\b|\bbrussels sprouts?\b/, days: 7 },
  { match: /\bherbs?\b|\bcilantro\b|\bparsley\b|\bbasil\b|\bdill\b|\bmint\b|\brosemary\b|\bthyme\b|\bchives?\b/, days: 7 },

  // Refrigerated vegetables
  { match: /\bbroccoli\b|\bcauliflower\b|\bcelery\b|\bcucumber\b|\bzucchini\b|\byellow squash\b|\bgreen bean(s)?\b|\basparagus\b|\bpepper(s)?\b|\bbell pepper(s)?\b/, days: 7 },
  { match: /\bmushroom(s)?\b/, days: 7 },
  { match: /\beggplant\b|\baubergine\b/, days: 7 },
  { match: /\bcorn\b/, days: 5 },
  { match: /\bpea(s)?\b|\bsnap pea(s)?\b|\bsnow pea(s)?\b/, days: 5 },
  { match: /\bokra\b/, days: 5 },

  // Longer-lasting vegetables
  { match: /\bcarrot(s)?\b|\bonion(s)?\b|\bgarlic\b|\bpotato(es)?\b|\bsweet potato(es)?\b|\bginger\b|\bshallot(s)?\b|\bbeet(s)?\b|\bturnip(s)?\b|\bparsnip(s)?\b|\brutabaga\b/, days: 30 },
  { match: /\bradish(es)?\b/, days: 14 },

  // Fruit
  { match: /\bbanana(s)?\b/, days: 5 },
  { match: /\bstrawberry\b|\bstrawberries\b|\bblueberry\b|\bblueberries\b|\braspberry\b|\braspberries\b|\bblackberry\b|\bblackberries\b/, days: 5 },
  { match: /\bapple(s)?\b/, days: 21 },
  { match: /\borange(s)?\b|\blemon(s)?\b|\blime(s)?\b|\bgrape(s)?\b|\bgrapefruit\b|\btangerine(s)?\b|\bclementine(s)?\b/, days: 14 },
  { match: /\bavocado(s)?\b|\bpeach(es)?\b|\bpear(s)?\b|\bplum(s)?\b|\bmango(es)?\b|\bkiwi\b|\bnectarine(s)?\b|\bapricot(s)?\b/, days: 7 },
  { match: /\btomato(es)?\b|\bcherry tomato(es)?\b|\bgrape tomato(es)?\b/, days: 7 },
  { match: /\bmelon\b|\bwatermelon\b|\bcantaloupe\b|\bhoneydew\b|\bpineapple\b/, days: 7 },
  { match: /\bpapaya\b|\bdragon fruit\b|\bpassion fruit\b/, days: 7 },
  { match: /\bpomegranate\b/, days: 14 },
  { match: /\bcherry\b|\bcherries\b/, days: 7 },

  // Fresh pasta / dough / refrigerated prepared items
  { match: /\bfresh pasta\b|\brefrigerated pasta\b|\bravioli\b|\btortellini\b/, days: 5 },
  { match: /\bpizza dough\b|\bcookie dough\b|\bpie crust\b/, days: 7 },
  { match: /\bhummus\b|\bguacamole\b|\bdip\b/, days: 7 },
  { match: /\bsalsa fresca\b|\bpico de gallo\b/, days: 5 },
  { match: /\bprepared salad\b|\bpotato salad\b|\bmacaroni salad\b|\bcoleslaw\b/, days: 4 },

  // Deli / leftovers / takeout
  { match: /\bleftover(s)?\b|\btakeout\b|\bcooked rice\b|\bcooked pasta\b/, days: 4 },
  { match: /\bsoup\b|\bstew\b|\bchili\b|\bcurry\b/, days: 4 },
  { match: /\bcasserole\b|\blasagna\b/, days: 4 },
  { match: /\bpizza\b/, days: 4 },
  { match: /\bsandwich\b|\bwrap sandwich\b|\bsub\b/, days: 3 },

  // Dry grains and staples
  { match: /\brice\b|\bpasta\b|\bnoodle(s)?\b|\bspaghetti\b|\bmacaroni\b|\bfettuccine\b|\bpenne\b/, days: 365 },
  { match: /\bflour\b|\bsugar\b|\bbrown sugar\b|\bpowdered sugar\b/, days: 365 },
  { match: /\boat(s|meal)?\b|\bgranola\b|\bcereal\b|\bgranola bar(s)?\b|\bprotein bar(s)?\b/, days: 180 },
  { match: /\bquinoa\b|\bbarley\b|\bcouscous\b|\bbulgur\b|\bfarro\b/, days: 365 },
  { match: /\bbean(s)?\b|\blentil(s)?\b|\bchickpea(s)?\b|\bsplit pea(s)?\b|\bblack beans?\b|\bpinto beans?\b|\bkidney beans?\b/, days: 365 },
  { match: /\bbreadcrumb(s)?\b|\bbreading\b|\bpanko\b/, days: 180 },

  // Nut butters, spreads, snacks
  { match: /\bpeanut butter\b|\balmond butter\b|\bnut butter\b|\bsunflower butter\b/, days: 180 },
  { match: /\bjam\b|\bjelly\b|\bpreserve(s)?\b|\bmarmalade\b/, days: 365 },
  { match: /\bnut(s)?\b|\bseed(s)?\b|\btrail mix\b|\bdried fruit\b|\braisin(s)?\b|\bcranberr(y|ies)\b|\bdates?\b|\bfigs?\b/, days: 180 },
  { match: /\bcracker(s)?\b|\bchip(s)?\b|\bpretzel(s)?\b|\bcookie(s)?\b|\bpopcorn\b/, days: 90 },
  { match: /\bchocolate\b|\bcandy\b/, days: 365 },

  // Baking and seasonings
  { match: /\bspice(s)?\b|\bseasoning(s)?\b|\bcumin\b|\bpaprika\b|\bcinnamon\b|\borigano\b|\boregano\b|\bturmeric\b|\bchili powder\b|\bgarlic powder\b|\bonion powder\b/, days: 365 },
  { match: /\bsalt\b|\bpepper\b|\bbaking soda\b|\bbaking powder\b|\bcornstarch\b|\bcocoa powder\b|\bgelatin\b|\byeast\b/, days: 365 },
  { match: /\bvanilla extract\b|\bextract\b|\balmond extract\b/, days: 730 },

  // Oils, sauces, condiments
  { match: /\boil\b|\bolive oil\b|\bvegetable oil\b|\bcanola oil\b|\bavocado oil\b|\bsesame oil\b|\bcoconut oil\b/, days: 365 },
  { match: /\bvinegar\b|\bapple cider vinegar\b|\bsoy sauce\b|\btamari\b|\bhot sauce\b|\bmustard\b|\bketchup\b|\bmayo(nnaise)?\b|\bbarbecue sauce\b|\branch\b|\bcaesar dressing\b|\bsalad dressing\b|\bteriyaki sauce\b|\bhoisin\b|\bfish sauce\b|\boyster sauce\b/, days: 180 },
  { match: /\bhoney\b|\bmaple syrup\b|\bagave\b|\bcorn syrup\b/, days: 365 },
  { match: /\btomato sauce\b|\btomato paste\b|\bpasta sauce\b|\bmarinara\b|\balfredo sauce\b|\bpesto\b|\bsalsa\b|\benchilada sauce\b|\bcurry paste\b/, days: 365 },
  { match: /\bpickle(s)?\b|\bolive(s)?\b|\bcapers?\b/, days: 365 },

  // Shelf-stable liquids and drinks
  { match: /\bcoffee\b|\bcoffee bean(s)?\b|\bground coffee\b|\btea\b|\btea bags?\b/, days: 365 },
  { match: /\bjuice\b|\bapple juice\b|\borange juice\b|\bcranberry juice\b/, days: 14 },
  { match: /\bsoda\b|\bseltzer\b|\bsparkling water\b|\benergy drink(s)?\b/, days: 180 },

  // Freezer items
  { match: /\bfrozen pizza\b|\bfrozen meal(s)?\b|\bfrozen dinner(s)?\b/, days: 180 },
  { match: /\bfrozen vegetables?\b|\bfrozen fruit\b/, days: 240 },
  { match: /\bfrozen chicken\b|\bfrozen beef\b|\bfrozen pork\b|\bfrozen fish\b|\bfrozen shrimp\b/, days: 180 },
  { match: /\bice cream\b|\bfrozen yogurt\b|\bsorbet\b/, days: 120 },
  { match: /\bfrozen\b/, days: 180 },

  // Breakfast / refrigerated misc
  { match: /\bbacon bits?\b|\bsausage links?\b|\bbreakfast sausage\b/, days: 7 },
  { match: /\bwaffle(s)?\b|\bpancake(s)?\b/, days: 5 },
  { match: /\bcream(er)?\b|\bcoffee creamer\b/, days: 14 },

  // Ethnic staples / grains / noodles
  { match: /\bramen\b|\budon\b|\bsoba\b|\bvermicelli\b|\brace noodle(s)?\b|\bpho noodle(s)?\b/, days: 365 },
  { match: /\bkimchi\b|\bsauerkraut\b/, days: 180 },
  { match: /\bmiso\b/, days: 365 },
  { match: /\bnori\b|\bseaweed\b/, days: 365 },

  // Generic shelf-stable categories
  { match: /\bcanned\b/, days: 730 },
  { match: /\bdried\b/, days: 180 }
];

  for (const rule of rules) {
    if (rule.match.test(name)) return rule.days;
  }

  return null;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
