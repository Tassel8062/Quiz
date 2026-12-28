'use strict';
// Comedy wrong answers: one of the three wrong options on every question is swapped for one of these.

const YEARS = [
  'Last Tuesday', 'Before Wi-Fi, so the Stone Age', 'When Nan was still fun', 'Next Thursday', '3 BC (Before Crocs)',
  'The year Dad last said sorry', 'Round about teatime', 'The year of the dry Sunday roast', 'Back when Dad had hair',
  'Before your mum was a twinkle', 'The day Greggs opened', 'Roughly the Jurassic',
];

const NUMBERS = [
  '69 (nice)', 'Loads', 'Eleventy', 'Over 9,000', 'Two and a bit', 'Minus four', 'A baker\'s dozen',
  'Same as Dad\'s pint count', 'How many biscuits Mum\'s hidden', 'More than you\'ve had hot dinners',
  'One, but a big one', 'Infinity and beyond', 'Seven-ish, give or take', 'Your IQ, so not many',
];

const GENERAL = [
  'Your nan after two sherries', 'A Greggs steak bake', 'Keith from the pub', 'The cat, probably', 'Whatever\'s growing in the fridge',
  'Uncle Gary\'s wig', 'Dad\'s internet history', 'The remote, down the back of the sofa', 'A Tesco meal deal', 'A haunted Furby',
  'Mushy peas', 'Barry from Accounts', 'Your ex', 'A traffic cone', 'Kevin', 'A pint of Stella and regret', 'Cheesy chips at 3am',
  'Grandad\'s false teeth', 'A Ginsters pasty in a lay-by', 'Crocs with socks', 'Next door\'s Ring doorbell', 'Wetherspoons',
  'A pigeon with one leg', 'Preston bus station', 'Your mum', 'Lynx Africa', 'A suspicious rash', 'The bloke off Bargain Hunt',
  'A wet weekend in Skegness', 'Absolutely no idea, mate',
];

const BY_CATEGORY = {
  'Christmas': [
    'Turkey Twizzlers', 'Santa\'s dodgy back', 'Three Wise Blokes', 'Mariah Carey defrosting', 'Nan asleep by 3pm',
    'A Lynx Africa gift set', 'Mrs Claus\'s divorce lawyer', 'Rudolph\'s drink-driving ban', 'The last strawberry cream',
    'Uncle Gary\'s cracker joke', 'A sprout up the nose', 'Dad assembling flat-pack at midnight', 'Brandy butter, neat',
    'The elf on the shelf, judging you',
  ],
  'Music': [
    'Crazy Frog', 'Dad singing in the shower', 'Mr Blobby', 'The Cheeky Girls', 'The ice cream van', 'A kazoo solo',
    'Uncle Gary\'s karaoke Bon Jovi', 'Nan\'s hearing aid squealing', 'A drunk choir in Wetherspoons', 'The Birdie Song',
    'Agadoo', 'Your nan\'s Steps tribute act', 'A recorder from Year 4', 'Whatever the teenagers listen to',
  ],
  'Film & TV': [
    'Mrs Brown\'s Boys', 'Bargain Hunt', 'Shrek\'s left buttock', 'A Love Island reject', 'The Teletubbies', 'Shaun the Sheep',
    'Dad asleep in front of the snooker', 'Postman Pat\'s cat', 'A Jeremy Kyle lie detector test', 'Gogglebox',
    'Countdown at 2am', 'The Antiques Roadshow\'s fake Rolex', 'Neighbours (the actual neighbours)', 'Bob the Builder',
  ],
  'Chick Flicks': [
    'A man who actually listens', 'Ryan Gosling\'s abs', 'Bridget Jones\'s big pants', 'Hugh Grant stammering at a door',
    'Your sad ex', 'A bottle of Pinot and a good cry', 'Patrick Swayze\'s hips', 'A rom-com set in Greggs', 'The friend zone',
    'A grown man holding a boombox', 'Three tubs of Ben & Jerry\'s', 'The bloke who never texts back', 'A wedding in Wigan',
  ],
  'Disney': [
    'Mickey Mouse\'s lawyers', 'Shrek (wrong studio, you plank)', 'Pumbaa\'s wind problem', 'A crab with anger issues',
    'Goofy\'s dodgy accountant', 'Olaf in July', 'Buzz Lightyear\'s midlife crisis', 'The Fairy Godmother\'s gin', 'Dopey (like you)',
    'A talking teapot on the sherry', 'Tinker Bell\'s ASBO', 'Prince Charming\'s Tinder', 'Mufasa (too soon)', 'The Disney+ subscription price',
  ],
  'Food & Drink': [
    'Turkey Twizzlers', 'A Pot Noodle', 'Spam fritters', 'Gravy granules', 'Pineapple on pizza', 'Prawn cocktail crisps',
    'Mum\'s dry roast', 'Babycham', 'A Fray Bentos pie', 'Microwaved fish in the office', 'Angel Delight', 'A Pot Noodle sandwich',
    'Vimto', 'Whatever Dad does to a barbecue',
  ],
  'Geography': [
    'Wigan', 'Narnia', 'Skegness', 'Atlantis', 'Just behind Aldi', 'The Bermuda Triangle', 'Preston bus station',
    'Barry Island', 'Middle Earth', 'The big roundabout near Ikea', 'Magaluf', 'Blackpool, on a wet Tuesday', 'The M6 roadworks', 'Hogwarts',
  ],
  'History': [
    'Henry VIII\'s ninth wife', 'Some bloke called Dave', 'Grandad\'s war stories', 'The Ancient Greggs', 'Vikings on a stag do',
    'Cleopatra\'s Tinder', 'A Roman in socks and sandals', 'Ye Olde Wetherspoons', 'Napoleon\'s little ego', 'The Great Gravy Shortage',
    'Henry VIII\'s divorce lawyer', 'Caveman Kevin', 'The Battle of the Buffet', 'A peasant called Nigel',
  ],
  'Science & Nature': [
    'Magic', 'Dad\'s farts', 'A very confused badger', 'Witchcraft', 'Blue raspberry', 'A pigeon with a grudge', 'Quantum spaghetti',
    'Seagulls nicking chips', 'Uranus (snigger)', 'Whatever\'s in the bottom of the fridge', 'A squirrel on Red Bull',
    'Dark matter (Mum\'s gravy)', 'Static from Nan\'s cardigan', 'Fairy dust',
  ],
  'Sport': [
    'Darts after eight pints', 'Synchronised drinking', 'Dad\'s Sunday league knees', 'Wii Fit', 'Competitive cheese rolling',
    'England winning on penalties', 'Extreme ironing', 'Sprinting to the bar at last orders', 'Toe wrestling', 'Bog snorkelling',
    'Uncle Gary\'s darts arm', 'Shin pads made of Kinder eggs', 'A pub quiz', 'Hungry Hippos (pro level)',
  ],
};

const pick = a => a[Math.floor(Math.random() * a.length)];

function jokeFor(category, correctText, options) {
  const c = String(correctText).trim();
  const taken = new Set(options.map(o => String(o).toLowerCase()));
  let pool;
  if (/^\d{3,4}( ?(AD|BC))?$/i.test(c)) pool = YEARS;
  else if (/\d/.test(c) && c.length <= 14) pool = NUMBERS;
  else {
    const cat = BY_CATEGORY[category] || [];
    pool = cat.length && Math.random() < 0.7 ? cat : GENERAL;
  }
  for (let i = 0; i < 6; i++) {
    const j = pick(pool);
    if (!taken.has(j.toLowerCase())) return j;
  }
  return null;
}

module.exports = { jokeFor };
