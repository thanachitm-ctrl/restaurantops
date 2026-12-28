create table if not exists shops (
  id serial primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists stations (
  id serial primary key,
  shop_id integer not null references shops(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists photos (
  id serial primary key,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists recipes (
  id serial primary key,
  shop_id integer not null references shops(id) on delete cascade,
  name text not null,
  yield_amount numeric,
  yield_unit text not null default '',
  yield_label text not null default '',
  prep_minutes integer,
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  allergens text[] not null default '{}',
  substitutions text not null default '',
  storage text not null default '',
  mistakes text not null default '',
  notes text not null default '',
  photo_id integer references photos(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists recipe_stations (
  recipe_id integer not null references recipes(id) on delete cascade,
  station_id integer not null references stations(id) on delete cascade,
  primary key (recipe_id, station_id)
);

create table if not exists recent_opens (
  id serial primary key,
  viewer_sub text not null,
  shop_id integer not null references shops(id) on delete cascade,
  recipe_id integer not null references recipes(id) on delete cascade,
  opened_at timestamptz not null default now()
);

create index if not exists stations_shop_idx on stations (shop_id, sort_order, id);
create index if not exists recipes_shop_idx on recipes (shop_id, name);
create index if not exists recipe_stations_station_idx on recipe_stations (station_id);
create index if not exists recent_opens_lookup_idx on recent_opens (viewer_sub, shop_id, opened_at desc);

insert into shops (id, name)
select 1, 'U Dessert Story'
where not exists (select 1 from shops);

insert into shops (id, name)
select 2, 'Taylor Street Coffee'
where not exists (select 1 from shops where name = 'Taylor Street Coffee');

select setval('shops_id_seq', greatest((select max(id) from shops), 1));

insert into stations (shop_id, name, sort_order)
select s.id, st.name, st.sort_order
from shops s
cross join (
  values
    ('Bar', 1),
    ('Kitchen', 2),
    ('Prep', 3),
    ('Pastry / Dessert', 4)
) as st(name, sort_order)
where s.name in ('U Dessert Story', 'Taylor Street Coffee')
  and not exists (
    select 1 from stations existing
    where existing.shop_id = s.id and existing.name = st.name
  );

-- U Dessert Story recipes
insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Thai Iced Tea', 16, 'oz', '1 drink', 6,
  $$[
    {"amount":2,"unit":"tbsp","name":"Thai tea mix","note":"Pantai or house blend"},
    {"amount":8,"unit":"oz","name":"hot water","note":"just off the boil"},
    {"amount":1.5,"unit":"oz","name":"sweetened condensed milk","note":""},
    {"amount":1,"unit":"oz","name":"evaporated milk","note":"for the float"},
    {"amount":1,"unit":"cup","name":"ice","note":""},
    {"amount":0.5,"unit":"tsp","name":"sugar","note":"only if the guest wants it sweeter"}
  ]$$::jsonb,
  $$[
    {"instruction":"Steep Thai tea mix in hot water for 4 minutes, then strain through a fine mesh.","photoId":null},
    {"instruction":"Stir condensed milk into the hot tea until fully dissolved.","photoId":null},
    {"instruction":"Fill a 16 oz cup with ice and pour the tea over it, leaving a little room at the top.","photoId":null},
    {"instruction":"Float evaporated milk on top and serve with a straw so the guest can mix it.","photoId":null}
  ]$$::jsonb,
  array['Milk'],
  'Oat milk can replace evaporated milk for the float. Keep condensed milk unless the guest asks for less sweet.',
  'Brewed tea concentrate holds 1 day refrigerated. Do not pre-ice cups.',
  'Do not skip the strain. Loose tea dust makes the drink cloudy and bitter. Do not pour evaporated milk in too early or the signature orange layer disappears.',
  'House standard is medium sweet. Ask before adding extra sugar.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Thai Iced Tea');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Matcha Latte', 12, 'oz', '1 drink', 5,
  $$[
    {"amount":2,"unit":"g","name":"ceremonial matcha","note":"sifted"},
    {"amount":2,"unit":"oz","name":"hot water","note":"175°F, not boiling"},
    {"amount":8,"unit":"oz","name":"milk","note":"whole milk is the house default"},
    {"amount":0.5,"unit":"oz","name":"simple syrup","note":"optional"}
  ]$$::jsonb,
  $$[
    {"instruction":"Sift matcha into a bowl so there are no clumps.","photoId":null},
    {"instruction":"Add hot water and whisk in a W motion until the surface is glossy and foamy.","photoId":null},
    {"instruction":"Steam milk to 140–150°F with a thin microfoam.","photoId":null},
    {"instruction":"Pour matcha into the cup, add syrup if requested, then pour milk and finish with a small foam cap.","photoId":null}
  ]$$::jsonb,
  array['Milk'],
  'Oat milk is the default dairy-free swap. Use 2 g matcha either way.',
  'Keep matcha tin sealed, away from heat and light. Discard opened tin after 4 weeks.',
  'Boiling water scorches matcha and turns it bitter. Do not dump unsifted powder into the cup.',
  'Iced version: same matcha shot, 8 oz cold milk, ice, no steam.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Matcha Latte');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Mango Sticky Rice', 2, 'portions', '', 35,
  $$[
    {"amount":1,"unit":"cup","name":"glutinous rice","note":"rinsed until water runs mostly clear"},
    {"amount":1,"unit":"cup","name":"coconut milk","note":"full fat, divided"},
    {"amount":0.33,"unit":"cup","name":"sugar","note":""},
    {"amount":0.25,"unit":"tsp","name":"salt","note":""},
    {"amount":1,"unit":"each","name":"ripe mango","note":"sliced"},
    {"amount":1,"unit":"tbsp","name":"toasted sesame seeds","note":"optional garnish"},
    {"amount":1,"unit":"tbsp","name":"crispy mung beans","note":"optional garnish"}
  ]$$::jsonb,
  $$[
    {"instruction":"Soak rinsed sticky rice in cold water for at least 30 minutes, then drain.","photoId":null},
    {"instruction":"Steam rice over simmering water for 20–25 minutes until tender and glossy.","photoId":null},
    {"instruction":"Warm 3/4 cup coconut milk with sugar and a pinch of salt. Do not boil hard.","photoId":null},
    {"instruction":"Fold the warm coconut sauce through the hot rice, cover, and rest 10 minutes.","photoId":null},
    {"instruction":"Plate rice with mango. Warm the remaining coconut milk with a pinch of salt and spoon it over the top.","photoId":null}
  ]$$::jsonb,
  array['Sesame'],
  'Skip sesame and mung beans if the guest has a seed allergy. Coconut milk is the sauce; do not swap in dairy.',
  'Assembled plates are for immediate service. Cooked rice holds 2 hours covered at room temp; refresh with a splash of coconut milk.',
  'Under-soaked rice stays chalky in the center. Boiling the coconut sauce can make it split.',
  'Mango should be ripe but still sliceable. If mango is pale, do not serve it.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Mango Sticky Rice');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Shibuya Honey Toast', 1, 'loaf', 'serves 2–3', 25,
  $$[
    {"amount":1,"unit":"each","name":"thick-cut milk bread loaf","note":"about 4 inches tall"},
    {"amount":2,"unit":"tbsp","name":"butter","note":"softened"},
    {"amount":2,"unit":"tbsp","name":"honey","note":""},
    {"amount":1,"unit":"tbsp","name":"sugar","note":""},
    {"amount":2,"unit":"scoops","name":"vanilla ice cream","note":""},
    {"amount":0.5,"unit":"cup","name":"whipped cream","note":""},
    {"amount":0.5,"unit":"cup","name":"seasonal fruit","note":"berries or mango"}
  ]$$::jsonb,
  $$[
    {"instruction":"Cut a deep grid into the loaf without slicing through the bottom crust.","photoId":null},
    {"instruction":"Brush butter, honey, and sugar over the cut faces and into the grid.","photoId":null},
    {"instruction":"Bake at 350°F for 12–15 minutes until the edges are deep gold and crisp.","photoId":null},
    {"instruction":"Pull the cubes slightly apart, add ice cream, whipped cream, and fruit, then finish with a honey drizzle.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'Dairy-free ice cream works if the guest asks. The bread itself still contains milk and egg unless a special loaf is prepped.',
  'Toast to order. Do not hold baked loaves; they soften within minutes.',
  'If the grid is too shallow, the center stays bready. If the oven is too hot, the honey burns before the middle warms.',
  'Serve immediately while the ice cream is just starting to melt into the warm bread.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Shibuya Honey Toast');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Crème Brûlée Crepe', 1, 'crepe', '', 12,
  $$[
    {"amount":1,"unit":"each","name":"plain crepe","note":"from the morning batch"},
    {"amount":3,"unit":"tbsp","name":"vanilla pastry cream","note":""},
    {"amount":1,"unit":"tbsp","name":"sugar","note":"for the brûlée top"},
    {"amount":0.25,"unit":"cup","name":"berries","note":""},
    {"amount":1,"unit":"tbsp","name":"whipped cream","note":"optional"}
  ]$$::jsonb,
  $$[
    {"instruction":"Warm the crepe on the griddle just until pliable.","photoId":null},
    {"instruction":"Spread pastry cream down the center, add berries, and fold into quarters.","photoId":null},
    {"instruction":"Sprinkle sugar evenly over the top and torch until the sugar melts into a thin amber glass.","photoId":null},
    {"instruction":"Rest 20 seconds so the crust sets, then plate with whipped cream if requested.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'Berry mix can change with the season. Keep pastry cream as the filling.',
  'Crepes hold 1 day covered in the cooler. Pastry cream holds 2 days. Torch to order.',
  'A wet crepe will tear. Too much sugar makes a thick candy lid instead of a crackable crust. Keep the torch moving.',
  'The crack should shatter with a spoon. If it bends, torch a few seconds longer.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Crème Brûlée Crepe');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Pandan Custard Base', 2, 'cups', '', 25,
  $$[
    {"amount":8,"unit":"each","name":"pandan leaves","note":"washed and knotted"},
    {"amount":1,"unit":"cup","name":"coconut milk","note":""},
    {"amount":0.5,"unit":"cup","name":"whole milk","note":""},
    {"amount":3,"unit":"each","name":"egg yolks","note":""},
    {"amount":0.33,"unit":"cup","name":"sugar","note":""},
    {"amount":2,"unit":"tbsp","name":"cornstarch","note":""},
    {"amount":0.25,"unit":"tsp","name":"salt","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Blend pandan leaves with the milks, then strain and squeeze out every drop of green liquid.","photoId":null},
    {"instruction":"Whisk yolks, sugar, cornstarch, and salt until smooth.","photoId":null},
    {"instruction":"Warm the pandan milk, then temper it into the yolks a ladle at a time.","photoId":null},
    {"instruction":"Return to the pan and cook over medium-low, stirring, until thick enough to coat a spoon.","photoId":null},
    {"instruction":"Strain into a clean container, press wrap onto the surface, and chill.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg'],
  'If pandan leaves are unavailable, use 1 tsp pandan extract in the warm milk and skip the blend.',
  'Label with date. Holds 3 days refrigerated. Do not freeze; the custard weeps.',
  'High heat scrambles the yolks. Skipping the strain leaves leaf fibers in the pastry cream.',
  'This base is used for crepes, toast fillings, and plated desserts.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Pandan Custard Base');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Mango Puree', 2, 'cups', '', 15,
  $$[
    {"amount":3,"unit":"each","name":"ripe mangoes","note":"peeled and cubed"},
    {"amount":2,"unit":"tbsp","name":"sugar","note":"adjust to fruit"},
    {"amount":1,"unit":"tbsp","name":"lime juice","note":""},
    {"amount":1,"unit":"pinch","name":"salt","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Blend mango, sugar, lime, and salt until completely smooth.","photoId":null},
    {"instruction":"Taste. Add a little more sugar only if the fruit is tart.","photoId":null},
    {"instruction":"Pass through a fine sieve if the puree will go into drinks.","photoId":null},
    {"instruction":"Transfer to a labeled squeeze bottle or hotel pan and chill.","photoId":null}
  ]$$::jsonb,
  array[]::text[],
  'If mangoes are pale, add a few pieces of ripe Ataulfo rather than more sugar.',
  'Holds 2 days refrigerated. Stir before each use. Discard if it smells fermented.',
  'Underripe mango makes a starchy puree. Do not add water to thin it; use a splash of mango juice if needed.',
  'Used for drinks, sticky rice plates, and dessert sauces.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Mango Puree');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Thai Basil Chicken Rice', 1, 'bowl', '', 18,
  $$[
    {"amount":6,"unit":"oz","name":"chicken thigh","note":"bite-size pieces"},
    {"amount":1,"unit":"cup","name":"jasmine rice","note":"cooked"},
    {"amount":4,"unit":"each","name":"garlic cloves","note":""},
    {"amount":2,"unit":"each","name":"Thai chilies","note":"adjust heat"},
    {"amount":1,"unit":"tbsp","name":"soy sauce","note":""},
    {"amount":1,"unit":"tsp","name":"oyster sauce","note":""},
    {"amount":1,"unit":"tsp","name":"fish sauce","note":""},
    {"amount":1,"unit":"cup","name":"Thai basil leaves","note":"packed"},
    {"amount":1,"unit":"each","name":"fried egg","note":"optional"}
  ]$$::jsonb,
  $$[
    {"instruction":"Pound garlic and chilies into a rough paste.","photoId":null},
    {"instruction":"Stir-fry the paste in hot oil until fragrant, then add chicken and cook through.","photoId":null},
    {"instruction":"Season with soy, oyster sauce, and fish sauce. Fold in basil off the heat.","photoId":null},
    {"instruction":"Spoon over rice and top with a fried egg if requested.","photoId":null}
  ]$$::jsonb,
  array['Soy', 'Fish', 'Egg'],
  'Skip the egg if the guest asks. For no fish sauce, use extra soy and a pinch of salt; tell the guest it is a substitution.',
  'Cook chicken to order. Cooked rice holds in the warmer for service.',
  'Basil turns black if it sits in the hot pan. Do not overcrowd or the chicken steams.',
  'Kitchen lunch bowl. Confirm chili heat before firing.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Thai Basil Chicken Rice');

-- Taylor Street Coffee recipes
insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Oat Cortado', 4.5, 'oz', '1 drink', 4,
  $$[
    {"amount":2,"unit":"oz","name":"espresso","note":"double shot"},
    {"amount":2.5,"unit":"oz","name":"oat milk","note":"barista blend"}
  ]$$::jsonb,
  $$[
    {"instruction":"Pull a double espresso into a 4.5 oz glass.","photoId":null},
    {"instruction":"Steam oat milk to 130–140°F with very little foam.","photoId":null},
    {"instruction":"Pour equal parts espresso and milk so the drink stays glossy, not cappuccino-foamy.","photoId":null}
  ]$$::jsonb,
  array[]::text[],
  'Whole milk if the guest wants a classic cortado. Keep the 1:1 ratio.',
  'Make to order. Do not hold steamed oat milk.',
  'Oat milk scorches easily. Stop steaming before it smells cooked. Too much foam turns this into a small latte.',
  'Serve in the cortado glass, not a to-go cup, unless the guest asks.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Oat Cortado');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Cold Brew Concentrate', 1, 'quart', '', 15,
  $$[
    {"amount":8,"unit":"oz","name":"coarsely ground coffee","note":"house cold brew blend"},
    {"amount":32,"unit":"oz","name":"cold filtered water","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Combine coffee and cold water in the brew vessel and stir until every ground is wet.","photoId":null},
    {"instruction":"Cover and steep 16–18 hours in the cooler.","photoId":null},
    {"instruction":"Strain through the filter bag, then through a paper filter if the batch looks muddy.","photoId":null},
    {"instruction":"Label with brew date and time. Dilute 1:1 with water or milk for service.","photoId":null}
  ]$$::jsonb,
  array[]::text[],
  'Decaf cold brew uses the same ratio with the decaf grind.',
  'Concentrate holds 7 days refrigerated. Keep covered. Discard if it tastes sour or papery.',
  'A fine grind makes the batch muddy and bitter. Do not steep at room temperature overnight.',
  'This is concentrate, not a finished drink. Never serve it undiluted unless the guest asks for a shot over ice.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Cold Brew Concentrate');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Vanilla Syrup', 2, 'cups', '', 15,
  $$[
    {"amount":1,"unit":"cup","name":"sugar","note":""},
    {"amount":1,"unit":"cup","name":"water","note":""},
    {"amount":1,"unit":"tbsp","name":"vanilla bean paste","note":"or 1 split bean"}
  ]$$::jsonb,
  $$[
    {"instruction":"Bring sugar and water to a simmer, stirring until the sugar dissolves.","photoId":null},
    {"instruction":"Remove from heat and stir in vanilla bean paste.","photoId":null},
    {"instruction":"Cool completely, then bottle and label with the date.","photoId":null}
  ]$$::jsonb,
  array[]::text[],
  'Sugar-free vanilla is a separate purchased syrup. Do not mix it into this batch.',
  'Holds 2 weeks refrigerated. Use a clean bottle every batch.',
  'Boiling too long thickens the syrup and makes drinks overly sweet. Do not add vanilla while the pot is still boiling hard.',
  'Standard pump is 1/4 oz unless the drink card says otherwise.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Vanilla Syrup');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Bacon Egg & Cheese Brioche', 1, 'sandwich', '', 10,
  $$[
    {"amount":1,"unit":"each","name":"brioche bun","note":"split and buttered"},
    {"amount":2,"unit":"each","name":"bacon strips","note":"cooked crisp"},
    {"amount":1,"unit":"each","name":"egg","note":""},
    {"amount":1,"unit":"slice","name":"cheddar","note":""},
    {"amount":1,"unit":"tbsp","name":"herb aioli","note":"see Prep card"}
  ]$$::jsonb,
  $$[
    {"instruction":"Toast the buttered brioche until the cut faces are golden.","photoId":null},
    {"instruction":"Fry the egg to the guest’s request; default is over-easy with a set white.","photoId":null},
    {"instruction":"Melt cheddar on the egg during the last few seconds.","photoId":null},
    {"instruction":"Spread aioli on both bun faces, stack bacon, egg, and cheese, and serve hot.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'Turkey bacon on request. Gluten-free bread only if a labeled loaf is in the freezer.',
  'Cook bacon in the morning batch and hold hot. Build sandwiches to order.',
  'A pale bun tastes stale. Do not bury a runny yolk unless the guest asked for it. Aioli goes on the bun, not under a wet egg, or the bread collapses.',
  'Confirm egg style when the ticket does not say.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Bacon Egg & Cheese Brioche');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Avocado Toast', 1, 'plate', '', 8,
  $$[
    {"amount":1,"unit":"slice","name":"country bread","note":"thick cut"},
    {"amount":0.5,"unit":"each","name":"ripe avocado","note":""},
    {"amount":1,"unit":"tsp","name":"lemon juice","note":""},
    {"amount":1,"unit":"pinch","name":"flaky salt","note":""},
    {"amount":1,"unit":"pinch","name":"chili flakes","note":""},
    {"amount":1,"unit":"tbsp","name":"olive oil","note":""},
    {"amount":1,"unit":"tsp","name":"hemp or sesame seeds","note":"optional"}
  ]$$::jsonb,
  $$[
    {"instruction":"Toast the bread until the crust is crisp and the center is still chewy.","photoId":null},
    {"instruction":"Mash avocado with lemon juice and a pinch of salt. Leave some texture.","photoId":null},
    {"instruction":"Spread avocado thickly, then finish with olive oil, chili flakes, and seeds.","photoId":null}
  ]$$::jsonb,
  array['Wheat', 'Sesame'],
  'Skip seeds for a seed allergy. Add a fried egg if the guest wants it; that adds Egg.',
  'Mash avocado to order. Cut fruit browns quickly.',
  'Underripe avocado tastes grassy. Over-toasting makes the slice brittle. Do not pre-mash a hotel pan for the rush.',
  'If the guest adds an egg, call it out on the allergen check.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Avocado Toast');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'House Chai Concentrate', 1, 'quart', '', 30,
  $$[
    {"amount":4,"unit":"cups","name":"water","note":""},
    {"amount":0.5,"unit":"cup","name":"black tea leaves","note":"or 12 tea bags"},
    {"amount":8,"unit":"each","name":"green cardamom pods","note":"crushed"},
    {"amount":2,"unit":"each","name":"cinnamon sticks","note":""},
    {"amount":6,"unit":"each","name":"whole cloves","note":""},
    {"amount":1,"unit":"tbsp","name":"fresh ginger","note":"sliced"},
    {"amount":1,"unit":"tsp","name":"black peppercorns","note":""},
    {"amount":0.5,"unit":"cup","name":"sugar","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Simmer water with the spices for 10 minutes.","photoId":null},
    {"instruction":"Add tea, steep 5 minutes, then strain.","photoId":null},
    {"instruction":"Stir in sugar while the concentrate is still hot.","photoId":null},
    {"instruction":"Cool, bottle, and label. For a latte, mix 1 part concentrate with 1 part steamed milk.","photoId":null}
  ]$$::jsonb,
  array[]::text[],
  'Oat milk is the usual dairy-free build. The concentrate itself is dairy-free.',
  'Holds 5 days refrigerated. Shake before each use.',
  'Over-steeping tea makes the chai harsh. Do not skip straining; clove bits in a drink are a guest complaint.',
  'Taste a cooled sample. It should be spicy first, sweet second.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'House Chai Concentrate');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Herb Aioli', 1.5, 'cups', '', 10,
  $$[
    {"amount":1,"unit":"cup","name":"mayonnaise","note":""},
    {"amount":1,"unit":"each","name":"garlic clove","note":"finely grated"},
    {"amount":1,"unit":"tbsp","name":"lemon juice","note":""},
    {"amount":1,"unit":"tbsp","name":"chopped parsley","note":""},
    {"amount":1,"unit":"tsp","name":"chopped chives","note":""},
    {"amount":0.25,"unit":"tsp","name":"black pepper","note":""},
    {"amount":0.25,"unit":"tsp","name":"salt","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Stir mayonnaise, garlic, lemon, herbs, salt, and pepper until evenly green.","photoId":null},
    {"instruction":"Taste and adjust salt or lemon.","photoId":null},
    {"instruction":"Pack into a labeled squeeze bottle and chill for at least 20 minutes before service.","photoId":null}
  ]$$::jsonb,
  array['Egg'],
  'Vegan mayo works if a guest asks; label the bottle clearly.',
  'Holds 3 days refrigerated. Discard if it separates or smells sharp.',
  'Raw garlic gets hotter as it sits. Do not add extra garlic to “make it pop.” Wet herbs thin the aioli.',
  'Used on the breakfast sandwich and as a side for potatoes.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Herb Aioli');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Brown Butter Cookie', 12, 'cookies', '', 40,
  $$[
    {"amount":0.75,"unit":"cup","name":"butter","note":"browned and cooled"},
    {"amount":0.75,"unit":"cup","name":"brown sugar","note":""},
    {"amount":0.25,"unit":"cup","name":"sugar","note":""},
    {"amount":1,"unit":"each","name":"egg","note":""},
    {"amount":1,"unit":"tsp","name":"vanilla","note":""},
    {"amount":1.5,"unit":"cups","name":"flour","note":""},
    {"amount":0.5,"unit":"tsp","name":"baking soda","note":""},
    {"amount":0.5,"unit":"tsp","name":"salt","note":""},
    {"amount":1,"unit":"cup","name":"chocolate chunks","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Brown the butter until the milk solids are amber and nutty, then cool until just warm.","photoId":null},
    {"instruction":"Cream browned butter with both sugars, then mix in egg and vanilla.","photoId":null},
    {"instruction":"Fold in flour, baking soda, and salt, then the chocolate.","photoId":null},
    {"instruction":"Scoop 12 portions, rest 20 minutes, and bake at 350°F for 11–13 minutes until the edges are set.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'Dark chocolate chunks are the house default. Do not swap in chips unless the pastry lead says so.',
  'Baked cookies hold 2 days in an airtight tin. Dough holds 1 day refrigerated.',
  'Butter that is still hot will melt the sugar and make thin cookies. Pull them when the centers still look a little soft.',
  'Finish with a pinch of flaky salt while warm.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Brown Butter Cookie');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Cinnamon Morning Bun', 8, 'buns', '', 90,
  $$[
    {"amount":1,"unit":"lb","name":"brioche dough","note":"from the morning bake or thawed"},
    {"amount":0.33,"unit":"cup","name":"butter","note":"softened"},
    {"amount":0.5,"unit":"cup","name":"brown sugar","note":""},
    {"amount":1,"unit":"tbsp","name":"cinnamon","note":""},
    {"amount":0.5,"unit":"cup","name":"powdered sugar","note":"for glaze"},
    {"amount":1,"unit":"tbsp","name":"milk","note":"for glaze"}
  ]$$::jsonb,
  $$[
    {"instruction":"Roll dough into a rectangle and spread with butter, brown sugar, and cinnamon.","photoId":null},
    {"instruction":"Roll tightly, cut 8 buns, and proof until puffy.","photoId":null},
    {"instruction":"Bake at 350°F for 18–22 minutes until deep gold.","photoId":null},
    {"instruction":"Whisk glaze and drizzle while the buns are still warm.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'A simple powdered-sugar dusting works if glaze is out.',
  'Best the day they are baked. Day-old buns can be warmed 30 seconds.',
  'Under-proofed buns bake dense. Too much glaze makes them soggy in the case.',
  'Pastry case item. Pull any bun that has slumped or dried at the edges.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Cinnamon Morning Bun');

insert into recipe_stations (recipe_id, station_id)
select r.id, s.id
from recipes r
join stations s on s.shop_id = r.shop_id
where (r.shop_id, r.name, s.name) in (
  (1, 'Thai Iced Tea', 'Bar'),
  (1, 'Matcha Latte', 'Bar'),
  (1, 'Mango Sticky Rice', 'Pastry / Dessert'),
  (1, 'Shibuya Honey Toast', 'Pastry / Dessert'),
  (1, 'Crème Brûlée Crepe', 'Pastry / Dessert'),
  (1, 'Pandan Custard Base', 'Prep'),
  (1, 'Mango Puree', 'Prep'),
  (1, 'Thai Basil Chicken Rice', 'Kitchen'),
  (2, 'Oat Cortado', 'Bar'),
  (2, 'Cold Brew Concentrate', 'Bar'),
  (2, 'Cold Brew Concentrate', 'Prep'),
  (2, 'Vanilla Syrup', 'Bar'),
  (2, 'Vanilla Syrup', 'Prep'),
  (2, 'Bacon Egg & Cheese Brioche', 'Kitchen'),
  (2, 'Avocado Toast', 'Kitchen'),
  (2, 'House Chai Concentrate', 'Prep'),
  (2, 'Herb Aioli', 'Prep'),
  (2, 'Brown Butter Cookie', 'Pastry / Dessert'),
  (2, 'Cinnamon Morning Bun', 'Pastry / Dessert')
)
and not exists (
  select 1 from recipe_stations rs
  where rs.recipe_id = r.id and rs.station_id = s.id
);
