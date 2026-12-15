-- Additive location metadata and student travel preferences. No source is enabled.
ALTER TABLE opportunities
  ADD COLUMN town_city varchar(120),
  ADD COLUMN region varchar(120),
  ADD COLUMN country_code varchar(2),
  ADD COLUMN workplace_latitude numeric(9,6),
  ADD COLUMN workplace_longitude numeric(9,6);

ALTER TABLE opportunities
  ADD CONSTRAINT opportunities_country_code_format_check
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  ADD CONSTRAINT opportunities_workplace_coordinates_pair_check
    CHECK ((workplace_latitude IS NULL) = (workplace_longitude IS NULL)),
  ADD CONSTRAINT opportunities_workplace_latitude_range_check
    CHECK (workplace_latitude IS NULL OR workplace_latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT opportunities_workplace_longitude_range_check
    CHECK (workplace_longitude IS NULL OR workplace_longitude BETWEEN -180 AND 180);

ALTER TABLE student_profiles
  ADD COLUMN travel_distance_preference varchar(32),
  ADD COLUMN happy_to_relocate boolean NOT NULL DEFAULT false;

ALTER TABLE student_profiles
  ADD CONSTRAINT student_profiles_travel_distance_preference_check
    CHECK (travel_distance_preference IS NULL OR travel_distance_preference IN ('nearby', 'regional', 'anywhere'));
