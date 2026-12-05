-- Seed durable public resources from official organisations.
-- These are guidance/catalogue links, not fabricated opportunities. Each row
-- keeps its official and source URL and a bounded review date.

INSERT INTO public.curated_resources
  (kind, title, summary, organisation, official_url, source_url, eligibility, location, route, tags, is_published, reviewed_at, review_due_at)
SELECT * FROM (VALUES
  (
    'career'::public.curated_resource_kind,
    'National Careers Service: career advice and job profiles',
    'Explore career decisions, job profiles, skills assessment and advice for getting a job or progressing in work.',
    'National Careers Service',
    'https://nationalcareers.service.gov.uk/',
    'https://nationalcareers.service.gov.uk/',
    'Open public service; check the page for route-specific requirements.',
    'England / online',
    'Career exploration',
    ARRAY['career exploration','job profiles','skills assessment'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'career'::public.curated_resource_kind,
    'GOV.UK: Find an apprenticeship',
    'Search and apply for apprenticeships in England. Apprenticeships combine paid work with training and a qualification.',
    'GOV.UK',
    'https://www.gov.uk/apply-apprenticeship',
    'https://www.gov.uk/apply-apprenticeship',
    'The GOV.UK page states that apprenticeships in England can be started from age 16 when not in full- or part-time education; check each vacancy.',
    'England',
    'Apprenticeship',
    ARRAY['apprenticeships','search','apply'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'career'::public.curated_resource_kind,
    'Apprenticeships.gov.uk: getting an apprenticeship',
    'Guidance on finding and applying for apprenticeships, preparing a CV and cover letter, interviews and reasonable adjustments.',
    'Apprenticeships.gov.uk',
    'https://www.apprenticeships.gov.uk/apprentices/getting-an-apprenticeship',
    'https://www.apprenticeships.gov.uk/apprentices/getting-an-apprenticeship',
    'Open public guidance; application requirements vary by vacancy and employer.',
    'England / online',
    'Application preparation',
    ARRAY['apprenticeships','CV','cover letter','interviews','adjustments'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'learning'::public.curated_resource_kind,
    'National Careers Service: find a course',
    'Search for online and classroom courses and connect learning choices to career planning.',
    'National Careers Service',
    'https://nationalcareers.service.gov.uk/find-a-course',
    'https://nationalcareers.service.gov.uk/find-a-course',
    'Course availability, entry requirements and funding vary by provider; check the provider page.',
    'England / online',
    'Learning and training',
    ARRAY['courses','training','skills'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'learning'::public.curated_resource_kind,
    'UCAS Discover: compare routes and next steps',
    'Explore careers, apprenticeships and university routes, including course research, subject guides and degree apprenticeships.',
    'UCAS',
    'https://www.ucas.com/discover',
    'https://www.ucas.com/discover',
    'Open public guidance; entry requirements and deadlines depend on the selected provider or route.',
    'UK / online',
    'Route comparison',
    ARRAY['university','apprenticeships','courses','career planning'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'learning'::public.curated_resource_kind,
    'UCAS: student finance and money guidance',
    'Review key student finance and money information before applying for higher education or an apprenticeship route.',
    'UCAS',
    'https://www.ucas.com/money',
    'https://www.ucas.com/money',
    'Finance rules vary by nation, course and personal circumstances; check current official guidance before applying.',
    'UK / online',
    'Student finance',
    ARRAY['student finance','money','higher education'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'support'::public.curated_resource_kind,
    'National Careers Service: careers advice',
    'Use the National Careers Service for advice with career decisions, job searching and progression, including support when applications do not succeed.',
    'National Careers Service',
    'https://nationalcareers.service.gov.uk/',
    'https://nationalcareers.service.gov.uk/',
    'Open public service; use the site contact and support routes shown on the current page.',
    'England / online',
    'Careers support',
    ARRAY['support','careers advice','job search'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  ),
  (
    'support'::public.curated_resource_kind,
    'Apprenticeships and Skills Helpdesk',
    'Use the national apprenticeships and skills helpdesk for free guidance when exploring or applying for an apprenticeship.',
    'Apprenticeships.gov.uk',
    'https://www.apprenticeships.gov.uk/apprentices/getting-an-apprenticeship',
    'https://www.apprenticeships.gov.uk/apprentices/getting-an-apprenticeship',
    'Contact details and availability should be checked on the current official page before use.',
    'England / online',
    'Application support',
    ARRAY['support','apprenticeships','helpdesk'],
    true,
    TIMESTAMPTZ '2026-12-05 00:00:00+00',
    TIMESTAMPTZ '2027-06-05 00:00:00+00'
  )
) AS seed(kind, title, summary, organisation, official_url, source_url, eligibility, location, route, tags, is_published, reviewed_at, review_due_at)
WHERE NOT EXISTS (
  SELECT 1 FROM public.curated_resources existing
  WHERE existing.official_url = seed.official_url
    AND existing.title = seed.title
);
