-- Sixteen more careers (November 2026), chosen because the course catalogue holds courses for
-- them: Chemical Engineer, Quantity Surveyor, Marketing Manager, Financial Analyst, Human
-- Resources Officer, Supply Chain Manager, Public Relations Officer, Journalist, Interior
-- Designer, Animator, Food Technologist, Chemist, Microbiologist, Statistician, Software Tester
-- and Database Administrator. Same evidence policy as 0019 and 0035
-- (docs/career-malaysia-audit.md):
--  * overview, responsibilities and skills are short Nexus paraphrases of the Malaysian
--    PERKESO / MYFutureJobs occupation profile, used only within its stated scope;
--  * study options cite the Malaysian body for the route (BEM, BQSM) plus MQA and UPU, and say
--    where a source could not be fully checked;
--  * O*NET is used ONLY for the occupational RIASEC interest code.
-- Checked 29 November 2026. Inserts only careers whose slug is not already present, so a replay
-- or an administrator-created career with the same slug is left untouched.

create or replace function pg_temp.c43_source(title text, publisher text, url text, scope text,
  jurisdiction text default 'Malaysia', access_note text default '') returns jsonb
language sql as $$
 select jsonb_build_object('source_id', url, 'title', title, 'publisher', publisher, 'url', url,
   'jurisdiction', jurisdiction, 'scope', scope, 'access_note', access_note, 'effective_on', null);
$$;
create or replace function pg_temp.c43_section(sources jsonb, kind text default 'source_informed',
  limitation text default null) returns jsonb
language sql as $$
 select jsonb_build_object('status', case when limitation is null then 'source_checked' else 'limited' end,
   'kind', kind, 'checked_on', '2026-11-29',
   'limitations', case when limitation is null then '[]'::jsonb else jsonb_build_array(limitation) end,
   'sources', sources);
$$;

create temporary table c43_careers(n int primary key, payload jsonb) on commit drop;
insert into c43_careers values
(21, $c${
 "name":"Chemical Engineer","slug":"chemical-engineer","field":"Engineering",
 "description":"Designs and develops large-scale chemical and physical production processes, from raw materials to finished products.",
 "responsibilities":["Design and develop chemical production processes","Test samples and run chemical experiments","Apply health, safety and environmental standards"],
 "skills":["Chemical process design","Chemistry and analytical chemistry","Laboratory testing","Health and safety standards"],
 "subjects":["MATH","ADD_MATH","PHYSICS","CHEMISTRY"],
 "study":["Choose an engineering degree accredited by the Engineering Accreditation Council so you can register with BEM.","Register as a Graduate Engineer, then work towards Professional Engineer (Ir.)."],
 "source":["Chemical Engineer","https://myfuturejobs.gov.my/chemical-engineer/","Occupational description, skills and knowledge areas; professional registration is separate."],
 "routes":[["Registration: Graduate Engineer and Professional Engineer","Board of Engineers Malaysia","https://bem.org.my/Landing/register","Graduate and Professional Engineer registration; programme admission is decided by each institution."]],
 "onet":["17-2041.00","Chemical Engineers","RIC","direct"]
}$c$::jsonb),
(22, $c${
 "name":"Quantity Surveyor","slug":"quantity-surveyor","field":"Engineering",
 "description":"Manages the cost of building and construction projects from the start to delivery, using resources efficiently while keeping to quality standards.",
 "responsibilities":["Manage project costs and budgets","Prepare construction documents and manage contracts","Track work progress and order supplies"],
 "skills":["Cost management","Contract management","Building construction principles","Construction documents"],
 "subjects":["MATH","ADD_MATH","BI","REKA_CIPTA"],
 "study":["Choose a quantity surveying degree and check that it is recognised by the Board of Quantity Surveyors Malaysia (BQSM).","Register with BQSM through its Assessment of Professional Competence (APC) after practical experience."],
 "source":["Quantity Surveyor","https://myfuturejobs.gov.my/quantity-surveyor/","Occupational description, skills and knowledge areas; professional registration is separate."],
 "routes":[["APC Registration","Board of Quantity Surveyors Malaysia","https://www.bqsm.gov.my/en/apc-registration/","Registration through the Assessment of Professional Competence; check the current guideline for the requirements."],["Guidelines for Tier I registration as a Professional Quantity Surveyor (PQS)","Board of Quantity Surveyors Malaysia","https://www.bqsm.gov.my/wp-content/uploads/2024/12/GUIDELINES_TIER_I_PQS_rev29.11.2024.pdf","Tier I (PQS) registration guideline, revision dated 29 November 2024."]],
 "limited":"BQSM's experience period, assessment format and list of recognised degrees were not checked in detail. Confirm them in the current BQSM guideline before choosing a programme.",
 "onet":["13-1051.00","Cost Estimators","CE","related"]
}$c$::jsonb),
(23, $c${
 "name":"Marketing Manager","slug":"marketing-manager","field":"Business & Finance",
 "description":"Plans and carries out a company's marketing, developing strategies and budgets and raising awareness of its products among target customers.",
 "responsibilities":["Plan marketing strategies and campaigns","Research markets and analyse buying trends","Set budgets and track marketing results"],
 "skills":["Marketing strategy","Market research","Brand and content marketing","Budgeting and pricing"],
 "subjects":["BI","MATH","PERNIAGAAN","EKONOMI"],
 "study":["A degree in marketing, digital marketing or business is the common route.","A diploma in marketing or business can start your career or lead on to a degree."],
 "source":["Marketing Manager","https://myfuturejobs.gov.my/marketing-manager/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["11-2021.00","Marketing Managers","EC","direct"]
}$c$::jsonb),
(24, $c${
 "name":"Financial Analyst","slug":"financial-analyst","field":"Business & Finance",
 "description":"Researches economic and financial matters such as profitability and asset management, and recommends decisions in the public or private sector.",
 "responsibilities":["Analyse financial statements and business data","Prepare financial reports and projections","Advise on financial decisions"],
 "skills":["Financial analysis","Financial reporting","Economics and statistics","Business research"],
 "subjects":["MATH","ADD_MATH","EKONOMI","PRINSIP_AKAUN"],
 "study":["A degree in finance, banking, economics or accounting is the common route.","A diploma in finance or banking can start your career or lead on to a degree."],
 "source":["Financial Analyst","https://myfuturejobs.gov.my/financial-analyst/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["13-2051.00","Financial and Investment Analysts","CEI","direct"]
}$c$::jsonb),
(25, $c${
 "name":"Human Resources Officer","slug":"human-resources-officer","field":"Business & Finance",
 "description":"Helps an employer select and keep suitable staff by recruiting, interviewing, running payroll and advising on pay, benefits and employment law.",
 "responsibilities":["Recruit, interview and shortlist candidates","Administer payroll and employee benefits","Arrange training and advise on employment law"],
 "skills":["Recruitment and interviewing","Payroll administration","Employment law","Confidentiality and communication"],
 "subjects":["BM","BI","EKONOMI","PERNIAGAAN"],
 "study":["A degree in human resource management or development is the common route.","A diploma in human resource management can start your career or lead on to a degree."],
 "source":["Human Resources Officer","https://myfuturejobs.gov.my/human-resources-officer/","Occupational description, skills and knowledge areas (including Malaysian employment legislation); no professional licence is described."],
 "routes":[],
 "onet":["13-1071.00","Human Resources Specialists","ECS","direct"]
}$c$::jsonb),
(26, $c${
 "name":"Supply Chain Manager","slug":"supply-chain-manager","field":"Business & Finance",
 "description":"Plans and coordinates how supplies are sourced, bought and distributed, from raw materials to finished products, and adjusts to changes in demand.",
 "responsibilities":["Plan sourcing and procurement of supplies","Manage inventory and supplier relationships","Analyse logistics costs and supply chain trends"],
 "skills":["Supply chain management","Supplier management","Inventory management","Cost estimation"],
 "subjects":["MATH","BI","EKONOMI","PERNIAGAAN"],
 "study":["A degree in logistics and supply chain management is the common route.","A diploma in business or international trade can start your career or lead on to a degree."],
 "source":["Supply Chain Manager","https://myfuturejobs.gov.my/supply-chain-manager/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["13-1081.00","Logisticians","CEI","related"]
}$c$::jsonb),
(27, $c${
 "name":"Public Relations Officer","slug":"public-relations-officer","field":"Social Sciences",
 "description":"Represents a company or organisation to the public and stakeholders, using communication strategies to explain its work and protect its image.",
 "responsibilities":["Develop public relations and communication strategies","Draft press releases and work with the media","Organise press conferences and present to the public"],
 "skills":["Public relations","Writing and communication","Media relations","Public speaking"],
 "subjects":["BM","BI","SEJARAH","EKONOMI"],
 "study":["A degree in mass communication (public relations or strategic communication) is the common route.","A diploma in mass communication can start your career or lead on to a degree."],
 "source":["Public Relations Officer","https://myfuturejobs.gov.my/public-relations-officer/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["27-3031.00","Public Relations Specialists","EAS","direct"]
}$c$::jsonb),
(28, $c${
 "name":"Journalist","slug":"journalist","field":"Social Sciences",
 "description":"Researches, verifies and writes news stories for newspapers, magazines, television and other media, following ethical and press law standards.",
 "responsibilities":["Research and verify news stories","Interview people and build news contacts","Write to deadline and follow editorial standards"],
 "skills":["News writing","Interviewing","Research and fact-checking","Media ethics and press law"],
 "subjects":["BM","BI","SEJARAH","EKONOMI"],
 "study":["A degree in mass communication, journalism or media studies is the common route.","A diploma in mass communication can start your career or lead on to a degree."],
 "source":["Journalist","https://myfuturejobs.gov.my/journalist/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["27-3023.00","News Analysts, Reporters, and Journalists","AIE","direct"]
}$c$::jsonb),
(29, $c${
 "name":"Interior Designer","slug":"interior-designer","field":"Creative & Design",
 "description":"Designs or renovates interior spaces, combining efficient use of space with an eye for aesthetics through layouts, lighting, colour and furnishings.",
 "responsibilities":["Turn client needs into interior design concepts","Prepare mood boards, drawings and design proposals","Manage budgets and project teams"],
 "skills":["Interior design","Technical drawing and design software","Portfolio presentation","Project management"],
 "subjects":["REKA_CIPTA","PSV","MATH","BI"],
 "study":["A diploma or degree in interior design or interior architecture is the common route.","Many programmes ask for a portfolio; check each programme."],
 "source":["Interior Designer","https://myfuturejobs.gov.my/interior-designer/","Occupational description and skills; no professional licence is described."],
 "routes":[],
 "onet":["27-1025.00","Interior Designers","AR","direct"]
}$c$::jsonb),
(30, $c${
 "name":"Animator","slug":"animator","field":"Creative & Design",
 "description":"Uses software to create animations, sequencing images to give the illusion of movement and tell stories through them.",
 "responsibilities":["Create animated narratives from a script or brief","Design graphics and develop animations","Deliver multimedia content on schedule and budget"],
 "skills":["Animation software","Graphic design","Storytelling and script analysis","Motion graphics"],
 "subjects":["PSV","REKA_CIPTA","ICT","BI"],
 "study":["A diploma or degree in animation, visual effects or creative multimedia is the common route.","A showreel or portfolio is usually part of the application."],
 "source":["Animator","https://myfuturejobs.gov.my/animator/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["27-1014.00","Special Effects Artists and Animators","AR","direct"]
}$c$::jsonb),
(31, $c${
 "name":"Food Technologist","slug":"food-technologist","field":"Science",
 "description":"Develops processes for making food and related products using chemical, physical and biological principles, and improves food production.",
 "responsibilities":["Develop and improve food production processes","Analyse food samples and follow up lab results","Apply food safety standards such as HACCP and GMP"],
 "skills":["Food science and technology","Food safety (HACCP and GMP)","Laboratory analysis","Process optimisation"],
 "subjects":["CHEMISTRY","BIOLOGY","MATH","PHYSICS"],
 "study":["A degree in food science or food technology is the common route.","Look for a programme that covers food safety and laboratory work."],
 "source":["Food Technologist","https://myfuturejobs.gov.my/food-technologist/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["19-1012.00","Food Scientists and Technologists","IRC","direct"]
}$c$::jsonb),
(32, $c${
 "name":"Chemist","slug":"chemist","field":"Science",
 "description":"Tests and analyses the chemical structure of substances in the laboratory, turning research into products and checking their quality and environmental impact.",
 "responsibilities":["Test and analyse chemical substances","Develop or improve chemical products","Document results and write technical reports"],
 "skills":["Analytical chemistry","Laboratory techniques","Chemical analysis equipment","Laboratory safety"],
 "subjects":["CHEMISTRY","MATH","PHYSICS","BIOLOGY"],
 "study":["A degree in chemistry or industrial chemistry is the common route.","Look for a programme with plenty of laboratory work."],
 "source":["Chemist","https://myfuturejobs.gov.my/chemist/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["19-2031.00","Chemists","IRC","direct"]
}$c$::jsonb),
(33, $c${
 "name":"Microbiologist","slug":"microbiologist","field":"Science",
 "description":"Studies microscopic organisms such as bacteria and fungi to understand and counter their effects on health, food, animals and the environment.",
 "responsibilities":["Collect and prepare biological samples","Detect and study microorganisms in the laboratory","Run experiments and record research data"],
 "skills":["Microbiology","Laboratory research methods","Molecular biology","Scientific data collection"],
 "subjects":["BIOLOGY","CHEMISTRY","MATH","SCIENCE"],
 "study":["A degree in microbiology, biotechnology or biochemistry is the common route.","Look for a programme with plenty of laboratory work."],
 "source":["Microbiologist","https://myfuturejobs.gov.my/microbiologist/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["19-1022.00","Microbiologists","IRC","direct"]
}$c$::jsonb),
(34, $c${
 "name":"Statistician","slug":"statistician","field":"Science",
 "description":"Collects and analyses numerical data from fields such as health, finance and business, and advises from the patterns found.",
 "responsibilities":["Collect, process and tabulate quantitative data","Apply statistical methods to find patterns","Interpret results and advise decision makers"],
 "skills":["Statistical analysis","Quantitative research","Mathematics","Data processing and quality checks"],
 "subjects":["MATH","ADD_MATH","ICT","BI"],
 "study":["A degree in statistics, mathematics or actuarial science is the common route.","Look for a programme that includes statistical software."],
 "source":["Statistician","https://myfuturejobs.gov.my/statistician/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["15-2041.00","Statisticians","IC","direct"]
}$c$::jsonb),
(35, $c${
 "name":"Software Tester","slug":"software-tester","field":"Computing & Technology",
 "description":"Tests software to make sure applications work properly before they reach users, and plans, documents and reports the results.",
 "responsibilities":["Plan and run software tests","Document test results and report findings","Reproduce problems that users report"],
 "skills":["Software testing","Unit testing","Test documentation","Critical problem solving"],
 "subjects":["MATH","ICT","SAINS_KOMP","BI"],
 "study":["A degree in computer science, software engineering or information technology is the common route.","A diploma in information technology can start your career or lead on to a degree."],
 "source":["Software Tester","https://myfuturejobs.gov.my/software-tester/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["15-1253.00","Software Quality Assurance Analysts and Testers","ICR","direct"]
}$c$::jsonb),
(36, $c${
 "name":"Database Administrator","slug":"database-administrator","field":"Computing & Technology",
 "description":"Tests, sets up and looks after computer databases, planning backups and security so data stays safe and available to users.",
 "responsibilities":["Design, set up and maintain databases","Plan backups and database security","Tune performance and troubleshoot problems"],
 "skills":["Database management systems","Data modelling","Query languages and scripting","Database security and backup"],
 "subjects":["MATH","ICT","SAINS_KOMP","BI"],
 "study":["A degree in computer science or information technology is the common route.","A diploma in information technology can start your career or lead on to a degree."],
 "source":["Database Administrator","https://myfuturejobs.gov.my/database-administrator/","Occupational description, skills and knowledge areas; no professional licence is described."],
 "routes":[],
 "onet":["15-1242.00","Database Administrators","CI","direct"]
}$c$::jsonb);

do $$
declare
  item record; d jsonb; route jsonb; occupational jsonb; routes jsonb; interests jsonb;
  limitation text; review jsonb;
begin
  for item in select * from c43_careers order by n loop
    d = item.payload;
    if exists(select 1 from public.careers where slug = d->>'slug') then continue; end if;
    limitation = d->>'limited';
    occupational = jsonb_build_array(pg_temp.c43_source(d#>>'{source,0}', 'PERKESO / MYFutureJobs',
      d#>>'{source,1}', d#>>'{source,2}'));
    routes = '[]';
    for route in select * from jsonb_array_elements(d->'routes') loop
      routes = routes || jsonb_build_array(pg_temp.c43_source(route->>0, route->>1, route->>2, route->>3));
    end loop;
    routes = routes || jsonb_build_array(
      pg_temp.c43_source('Malaysian Qualifications Register', 'Malaysian Qualifications Agency',
        'https://www.mqa.gov.my/mqr/english/ecarianakr.cfm',
        'Lookup of accredited programmes; does not decide admission or credit transfer.'),
      pg_temp.c43_source('UPU admission information', 'Ministry of Higher Education', 'https://upu.mohe.gov.my/',
        'Public-institution application information and programme requirement links. Check the institution directly for other routes.'));
    interests = jsonb_build_array(pg_temp.c43_source(d#>>'{onet,1}', 'O*NET OnLine',
      'https://www.onetonline.org/link/summary/' || (d#>>'{onet,0}'),
      'Occupational RIASEC interest code only. U.S. reference occupation; not Malaysian work, admission or registration guidance.',
      'United States'));
    interests = jsonb_set(interests, '{0,source_id}', to_jsonb(d#>>'{onet,0}'));
    review = jsonb_build_object(
      'status', case when limitation is null then 'source_checked' else 'limited' end,
      'checked_on', '2026-11-29',
      'limitations', case when limitation is null then '[]'::jsonb else jsonb_build_array(limitation) end,
      'sections', jsonb_build_object(
        'overview', pg_temp.c43_section(occupational),
        'responsibilities', pg_temp.c43_section(occupational),
        'skills', pg_temp.c43_section(occupational),
        'subjects', pg_temp.c43_section(occupational, 'nexus_planning'),
        'study_options', pg_temp.c43_section(routes, 'nexus_planning', limitation),
        'interests', pg_temp.c43_section(interests)));
    insert into public.careers (id, name, slug, field, description, responsibilities, required_skills,
      useful_subjects, education_routes, riasec_profile, reference_occupations, content_review, is_active)
    values (('b0000000-0000-4000-8000-' || lpad(item.n::text, 12, '0'))::uuid,
      d->>'name', d->>'slug', d->>'field', d->>'description',
      array(select jsonb_array_elements_text(d->'responsibilities')),
      array(select jsonb_array_elements_text(d->'skills')),
      array(select jsonb_array_elements_text(d->'subjects')),
      array(select jsonb_array_elements_text(d->'study')),
      d#>>'{onet,2}',
      jsonb_build_array(jsonb_build_object('reference_id', d#>>'{onet,0}', 'name', d#>>'{onet,1}',
        'interest_code', d#>>'{onet,2}', 'mapping_kind', d#>>'{onet,3}',
        'scope_note', 'U.S. reference occupation used only for its RIASEC interest code.',
        'interest_source_id', d#>>'{onet,0}')),
      review, true)
    on conflict (id) do nothing;
  end loop;
end $$;
