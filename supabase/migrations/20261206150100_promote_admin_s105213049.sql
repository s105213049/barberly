-- One-off (M2.1 prerequisite B3): promote exactly one known account to admin.
-- Run without a signed-in user, so guard_profile_role allows it. There is no self-serve admin path.
update public.profiles
set role = 'admin'
where email = 's105213049@gmail.com';
