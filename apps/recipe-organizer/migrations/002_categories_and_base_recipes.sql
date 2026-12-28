alter table recipes
  add column if not exists base_recipe_ids integer[] not null default '{}';

alter table recipe_stations
  add column if not exists category_id integer;

create table if not exists station_categories (
  id serial primary key,
  station_id integer not null references stations(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create unique index if not exists station_categories_station_name_idx
  on station_categories (station_id, lower(name));
create index if not exists station_categories_station_idx
  on station_categories (station_id, sort_order, id);
create index if not exists recipe_stations_category_idx
  on recipe_stations (category_id);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'recipe_stations_category_id_fkey'
  ) then
    alter table recipe_stations
      add constraint recipe_stations_category_id_fkey
      foreign key (category_id) references station_categories(id) on delete set null;
  end if;
end $$;

-- Default categories for every shop station that does not have them yet.
insert into station_categories (station_id, name, sort_order)
select s.id, c.name, c.sort_order
from stations s
join shops sh on sh.id = s.shop_id
join (
  values
    ('U Dessert Story', 'Bar', 'Milk Tea', 1),
    ('U Dessert Story', 'Bar', 'Alcohol', 2),
    ('U Dessert Story', 'Bar', 'Tea', 3),
    ('U Dessert Story', 'Bar', 'Matcha', 4),
    ('U Dessert Story', 'Bar', 'Espresso / Coffee', 5),
    ('U Dessert Story', 'Kitchen', 'Rice Bowls', 1),
    ('U Dessert Story', 'Kitchen', 'Noodles', 2),
    ('U Dessert Story', 'Kitchen', 'Small Plates', 3),
    ('U Dessert Story', 'Prep', 'Sauces & Custards', 1),
    ('U Dessert Story', 'Prep', 'Fruit Preps', 2),
    ('U Dessert Story', 'Prep', 'Doughs & Batters', 3),
    ('U Dessert Story', 'Prep', 'Syrups & Concentrates', 4),
    ('U Dessert Story', 'Pastry / Dessert', 'Crepe Cakes', 1),
    ('U Dessert Story', 'Pastry / Dessert', 'Toast & Crepes', 2),
    ('U Dessert Story', 'Pastry / Dessert', 'Traditional Desserts', 3),
    ('Taylor Street Coffee', 'Bar', 'Espresso / Coffee', 1),
    ('Taylor Street Coffee', 'Bar', 'Tea', 2),
    ('Taylor Street Coffee', 'Bar', 'Matcha', 3),
    ('Taylor Street Coffee', 'Bar', 'Milk Tea', 4),
    ('Taylor Street Coffee', 'Kitchen', 'Breakfast Sandwiches', 1),
    ('Taylor Street Coffee', 'Kitchen', 'Toast', 2),
    ('Taylor Street Coffee', 'Kitchen', 'Small Plates', 3),
    ('Taylor Street Coffee', 'Prep', 'Syrups & Concentrates', 1),
    ('Taylor Street Coffee', 'Prep', 'Sauces', 2),
    ('Taylor Street Coffee', 'Prep', 'Doughs & Batters', 3),
    ('Taylor Street Coffee', 'Pastry / Dessert', 'Cookies', 1),
    ('Taylor Street Coffee', 'Pastry / Dessert', 'Morning Buns', 2),
    ('Taylor Street Coffee', 'Pastry / Dessert', 'Toast & Crepes', 3)
) as c(shop_name, station_name, name, sort_order)
  on sh.name = c.shop_name and s.name = c.station_name
where not exists (
  select 1 from station_categories existing
  where existing.station_id = s.id and lower(existing.name) = lower(c.name)
);

-- New prep and plated recipes used as working base-recipe examples.
insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Pandan Crepe', 8, 'crepes', '1 batch', 25,
  $$[
    {"amount":1,"unit":"cup","name":"cake flour","note":"sifted"},
    {"amount":2,"unit":"each","name":"eggs","note":""},
    {"amount":1.25,"unit":"cups","name":"whole milk","note":""},
    {"amount":0.25,"unit":"cup","name":"coconut milk","note":""},
    {"amount":2,"unit":"tbsp","name":"sugar","note":""},
    {"amount":2,"unit":"tbsp","name":"melted butter","note":"plus more for the pan"},
    {"amount":1,"unit":"tsp","name":"pandan extract","note":"or 6 blended pandan leaves, strained"},
    {"amount":0.25,"unit":"tsp","name":"salt","note":""}
  ]$$::jsonb,
  $$[
    {"instruction":"Whisk eggs, milk, coconut milk, sugar, salt, and pandan until the batter is evenly green.","photoId":null},
    {"instruction":"Sift in cake flour and whisk until smooth, then stir in melted butter. Rest the batter 15 minutes.","photoId":null},
    {"instruction":"Heat a nonstick pan over medium-low and brush with a little butter.","photoId":null},
    {"instruction":"Pour a thin ladle of batter, swirl to coat, and cook until the edges lift, about 45 seconds.","photoId":null},
    {"instruction":"Flip and cook 15 seconds more. Stack between parchment so the crepes stay flexible.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'If pandan extract is out, blend 6 pandan leaves with the milk and strain well before mixing the batter.',
  'Stack cooled crepes, wrap, and refrigerate up to 1 day. Bring to room temp before layering a cake.',
  'A hot pan makes lacy holes. Thick batter will not roll or stack cleanly. Do not skip the rest or the crepes tear.',
  'This is the base for Coconut Crepe Cake. Make a full batch even if you only need part of it for one cake.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Pandan Crepe');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 1, 'Coconut Crepe Cake', 1, 'cake', '8 slices', 40,
  $$[
    {"amount":1,"unit":"batch","name":"Pandan Crepe","note":"cooled, from Prep","baseRecipeId":null},
    {"amount":2,"unit":"cups","name":"coconut cream","note":"chilled overnight"},
    {"amount":0.33,"unit":"cup","name":"powdered sugar","note":""},
    {"amount":1,"unit":"tsp","name":"vanilla","note":""},
    {"amount":0.25,"unit":"tsp","name":"salt","note":""},
    {"amount":0.5,"unit":"cup","name":"toasted coconut flakes","note":"for the top"}
  ]$$::jsonb,
  $$[
    {"instruction":"Make or pull a full batch of Pandan Crepe from Prep and let the stack cool completely.","photoId":null},
    {"instruction":"Whip chilled coconut cream with powdered sugar, vanilla, and salt to soft peaks.","photoId":null},
    {"instruction":"Spread a thin layer of coconut cream on a crepe, stack the next crepe, and repeat until the batch is used.","photoId":null},
    {"instruction":"Finish the top with coconut cream and toasted coconut. Chill at least 30 minutes before slicing.","photoId":null}
  ]$$::jsonb,
  array['Milk', 'Egg', 'Wheat'],
  'Dairy whipped cream can replace coconut cream if a guest asks; the cake will taste less coconut-forward.',
  'Assembled cake holds 1 day refrigerated. Slice with a hot dry knife.',
  'Warm crepes melt the cream and make the layers slide. Do not skip the chill or the slices collapse.',
  'Open the Pandan Crepe card from Prep if the morning batch is not ready.'
where not exists (select 1 from recipes where shop_id = 1 and name = 'Coconut Crepe Cake');

insert into recipes (
  shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
  ingredients, steps, allergens, substitutions, storage, mistakes, notes
)
select 2, 'Chai Latte', 12, 'oz', '1 drink', 5,
  $$[
    {"amount":6,"unit":"oz","name":"House Chai Concentrate","note":"from Prep","baseRecipeId":null},
    {"amount":6,"unit":"oz","name":"milk","note":"whole milk is the house default"},
    {"amount":1,"unit":"cup","name":"ice","note":"for the iced build only"}
  ]$$::jsonb,
  $$[
    {"instruction":"Shake the chai concentrate, then measure 6 oz into the cup.","photoId":null},
    {"instruction":"For a hot latte, steam milk to 140–150°F and pour over the concentrate.","photoId":null},
    {"instruction":"For an iced latte, fill the cup with ice, add cold milk, and stir.","photoId":null}
  ]$$::jsonb,
  array['Milk'],
  'Oat milk is the default dairy-free swap. Keep the 1:1 concentrate-to-milk ratio.',
  'Make to order. Keep concentrate refrigerated and shake before each drink.',
  'Do not steam the concentrate or it tastes cooked and dull. Under-shaken concentrate pours weak on top and syrupy at the bottom.',
  'Open the House Chai Concentrate card in Prep if the bottle is empty or past date.'
where not exists (select 1 from recipes where shop_id = 2 and name = 'Chai Latte');

insert into recipe_stations (recipe_id, station_id)
select r.id, s.id
from recipes r
join stations s on s.shop_id = r.shop_id
where (r.shop_id, r.name, s.name) in (
  (1, 'Pandan Crepe', 'Prep'),
  (1, 'Coconut Crepe Cake', 'Pastry / Dessert'),
  (2, 'Chai Latte', 'Bar')
)
and not exists (
  select 1 from recipe_stations rs
  where rs.recipe_id = r.id and rs.station_id = s.id
);

-- Point finished recipes at their prep bases.
update recipes cake
set
  ingredients = (
    select jsonb_agg(
      case
        when elem->>'name' = 'Pandan Crepe' then
          elem || jsonb_build_object(
            'baseRecipeId',
            (select id from recipes where shop_id = 1 and name = 'Pandan Crepe' limit 1)
          )
        else elem
      end
    )
    from jsonb_array_elements(cake.ingredients) elem
  ),
  base_recipe_ids = array(
    select id from recipes where shop_id = 1 and name = 'Pandan Crepe'
  )
where cake.shop_id = 1 and cake.name = 'Coconut Crepe Cake';

update recipes drink
set
  ingredients = (
    select jsonb_agg(
      case
        when elem->>'name' = 'House Chai Concentrate' then
          elem || jsonb_build_object(
            'baseRecipeId',
            (select id from recipes where shop_id = 2 and name = 'House Chai Concentrate' limit 1)
          )
        else elem
      end
    )
    from jsonb_array_elements(drink.ingredients) elem
  ),
  base_recipe_ids = array(
    select id from recipes where shop_id = 2 and name = 'House Chai Concentrate'
  )
where drink.shop_id = 2 and drink.name = 'Chai Latte';

update recipes sandwich
set
  ingredients = (
    select jsonb_agg(
      case
        when elem->>'name' = 'herb aioli' then
          elem || jsonb_build_object(
            'baseRecipeId',
            (select id from recipes where shop_id = 2 and name = 'Herb Aioli' limit 1)
          )
        else elem
      end
    )
    from jsonb_array_elements(sandwich.ingredients) elem
  ),
  base_recipe_ids = array(
    select id from recipes where shop_id = 2 and name = 'Herb Aioli'
  )
where sandwich.shop_id = 2 and sandwich.name = 'Bacon Egg & Cheese Brioche';

-- Assign existing and new recipes to station categories.
update recipe_stations rs
set category_id = c.id
from recipes r, stations s, station_categories c
where rs.recipe_id = r.id
  and rs.station_id = s.id
  and c.station_id = s.id
  and (r.shop_id, r.name, s.name, c.name) in (
    (1, 'Thai Iced Tea', 'Bar', 'Tea'),
    (1, 'Matcha Latte', 'Bar', 'Matcha'),
    (1, 'Mango Sticky Rice', 'Pastry / Dessert', 'Traditional Desserts'),
    (1, 'Shibuya Honey Toast', 'Pastry / Dessert', 'Toast & Crepes'),
    (1, 'Crème Brûlée Crepe', 'Pastry / Dessert', 'Toast & Crepes'),
    (1, 'Coconut Crepe Cake', 'Pastry / Dessert', 'Crepe Cakes'),
    (1, 'Pandan Custard Base', 'Prep', 'Sauces & Custards'),
    (1, 'Mango Puree', 'Prep', 'Fruit Preps'),
    (1, 'Pandan Crepe', 'Prep', 'Doughs & Batters'),
    (1, 'Thai Basil Chicken Rice', 'Kitchen', 'Rice Bowls'),
    (2, 'Oat Cortado', 'Bar', 'Espresso / Coffee'),
    (2, 'Chai Latte', 'Bar', 'Tea'),
    (2, 'Cold Brew Concentrate', 'Bar', 'Espresso / Coffee'),
    (2, 'Cold Brew Concentrate', 'Prep', 'Syrups & Concentrates'),
    (2, 'Vanilla Syrup', 'Bar', 'Espresso / Coffee'),
    (2, 'Vanilla Syrup', 'Prep', 'Syrups & Concentrates'),
    (2, 'Bacon Egg & Cheese Brioche', 'Kitchen', 'Breakfast Sandwiches'),
    (2, 'Avocado Toast', 'Kitchen', 'Toast'),
    (2, 'House Chai Concentrate', 'Prep', 'Syrups & Concentrates'),
    (2, 'Herb Aioli', 'Prep', 'Sauces'),
    (2, 'Brown Butter Cookie', 'Pastry / Dessert', 'Cookies'),
    (2, 'Cinnamon Morning Bun', 'Pastry / Dessert', 'Morning Buns')
  );
