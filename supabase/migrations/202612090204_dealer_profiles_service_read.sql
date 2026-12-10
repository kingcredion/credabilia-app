-- The label tool (edge function dealer-admin, service role) reads the dealer's saved contact email to put it on the shipping label's from address.
-- The table had no SELECT for the service role, so the email came back empty and Shippo refused the label ("address from email must not be empty").
grant select on public.dealer_profiles to service_role;
