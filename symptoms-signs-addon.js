/* MediAssist AI — Symptoms and Signs add-on (500+ terms)
 * Two separate sections: "Symptoms" (what the patient reports) and "Signs" (what the doctor finds).
 * Type initials or a few letters (e.g. SOB, CP, PND, LOW, JVP, GCS) and tap the full term, exactly like the
 * medicine search. Chosen symptoms go to the HPI box; chosen signs go to the O/E box.
 * Self-contained: no network needed. Terms are prompts only; the doctor confirms each one.
 */
(() => {
  "use strict";

  // Format of each group: [system, "term|alias,alias; term; term|alias"]
  const SYMPTOMS = [
    ["General", "fever; high-grade fever; low-grade fever; intermittent fever; continuous fever; remittent fever; fever with chills and rigors; evening rise of temperature; step-ladder pattern fever; fever for more than one week; night sweats; fatigue; generalised weakness; malaise; easy fatiguability; reduced exercise tolerance; loss of appetite|LOA,anorexia; weight loss|LOW; unintentional weight loss; weight gain; excessive sleepiness|hypersomnia; poor sleep; insomnia; body aches|myalgia; generalised itching|pruritus; heat intolerance; cold intolerance; swelling of feet; facial puffiness; generalised body swelling; lethargy; dizziness; fainting|syncope; near-fainting|presyncope; chills; rigors; feeling hot; excessive sweating|hyperhidrosis; dry mouth|xerostomia; excessive thirst|polydipsia; feeling of impending doom"],
    ["Cardiovascular", "chest pain|CP; central chest pain; left-sided chest pain; pleuritic chest pain; chest tightness; chest heaviness; crushing chest pain; chest pain on exertion|exertional angina; chest pain at rest; tearing chest pain; burning chest pain; palpitations; racing heart; skipped beats; shortness of breath|SOB,dyspnoea,dyspnea; shortness of breath on exertion|DOE; breathlessness at rest; breathlessness on lying flat|orthopnoea,orthopnea; sudden waking with breathlessness|PND,paroxysmal nocturnal dyspnoea; ankle swelling; leg swelling; calf pain; pain in legs on walking|claudication,intermittent claudication; rest pain in legs; cold extremities; blue discolouration of fingers; fainting on exertion|syncope on exertion; dizziness on standing|postural dizziness; sweating with chest pain; pain radiating to left arm; pain radiating to jaw; pain radiating to back; nocturnal cough; swelling of legs in the evening; fatigue on mild exertion"],
    ["Respiratory", "cough; dry cough; productive cough; cough with sputum; cough with blood|haemoptysis,hemoptysis; chronic cough; cough for more than two weeks; nocturnal cough; barking cough; whooping cough; cough after meals; wheeze; noisy breathing; difficulty breathing; rapid breathing|tachypnoea; hoarseness of voice; sore throat; runny nose|rhinorrhoea,rhinorrhea; nasal congestion; sneezing; nosebleed|epistaxis; loss of smell|anosmia; loss of taste|ageusia; chest congestion; yellow sputum; green sputum; frothy sputum; rusty sputum; foul-smelling sputum; pain on deep breathing; snoring; pauses in breathing during sleep|sleep apnoea,OSA; recurrent chest infections; choking sensation; post-nasal drip; tightness in the throat; difficulty breathing at night; breathlessness on walking uphill; breathlessness on climbing stairs"],
    ["Gastrointestinal", "nausea; vomiting; nausea and vomiting|N/V; vomiting after meals; projectile vomiting; blood in vomit|haematemesis,hematemesis; coffee-ground vomit; abdominal pain; epigastric pain; right upper abdominal pain|RUQ pain; left upper abdominal pain|LUQ pain; right lower abdominal pain|RIF pain; left lower abdominal pain|LIF pain; lower abdominal pain; periumbilical pain; colicky abdominal pain; diffuse abdominal pain; abdominal pain relieved by food; abdominal pain worse after food; abdominal pain after fatty meals; abdominal pain relieved by passing stool; heartburn; acid regurgitation; belching; bloating; abdominal distension; flatulence; indigestion|dyspepsia; early satiety; difficulty swallowing|dysphagia; painful swallowing|odynophagia; diarrhoea|diarrhea; watery diarrhoea; bloody diarrhoea; mucus in stool; constipation; alternating constipation and diarrhoea; black tarry stool|melaena,melena; bright red blood from the rectum|BPR,PR bleeding,haematochezia; pain on passing stool; feeling of incomplete evacuation|tenesmus; faecal incontinence; yellow discolouration of eyes|jaundice,icterus; dark urine; pale stools; itching with jaundice; hiccups; anal itching|pruritus ani; anal pain; mouth ulcers; bad breath|halitosis; swelling in the groin; lump in the abdomen; loss of appetite with abdominal pain; abdominal swelling|ascites; offensive stools; greasy stools|steatorrhoea,steatorrhea; undigested food in stool; passage of worms in stool; excessive salivation"],
    ["Urinary and renal", "burning on passing urine|dysuria,burning micturition; frequent urination|frequency; urgency of urine; passing urine at night|nocturia; hesitancy; weak urine stream|poor stream; terminal dribbling; feeling of incomplete emptying; inability to pass urine|retention of urine; leakage of urine|incontinence; leakage of urine on coughing|stress incontinence; blood in urine|haematuria,hematuria; frothy urine; reduced urine output|oliguria; excessive urine output|polyuria; no urine output|anuria; cloudy urine; foul-smelling urine; flank pain|loin pain; pain from loin to groin|renal colic; bedwetting|enuresis; pain at the end of passing urine; pain during intercourse|dyspareunia; scrotal pain; scrotal swelling; penile discharge; difficulty starting urine; passing stones in urine; swelling of face in the morning; erectile dysfunction|ED; reduced libido; blood in semen|haematospermia"],
    ["Gynaecological and obstetric", "irregular periods; heavy periods|menorrhagia; absent periods|amenorrhoea,amenorrhea; painful periods|dysmenorrhoea,dysmenorrhea; bleeding between periods|intermenstrual bleeding; bleeding after menopause|postmenopausal bleeding; bleeding after intercourse|postcoital bleeding; frequent periods|polymenorrhoea; infrequent periods|oligomenorrhoea; vaginal discharge; foul-smelling vaginal discharge; vaginal itching; pelvic pain; lower abdominal pain in pregnancy; vaginal bleeding in pregnancy; leaking of fluid from the vagina|PV leak; reduced fetal movements; labour pains; morning sickness; persistent vomiting in pregnancy|hyperemesis gravidarum; breast lump; breast pain|mastalgia; nipple discharge; hot flushes; difficulty conceiving|infertility; missed period; breast engorgement; painful intercourse; pelvic heaviness; swelling of feet in pregnancy; headache in pregnancy; blurred vision in pregnancy; burning in the vagina; excessive facial hair|hirsutism"],
    ["Neurological", "headache; severe headache; one-sided headache|unilateral headache; throbbing headache; band-like headache; sudden severe headache|thunderclap headache; early morning headache; headache with vomiting; headache worse on lying down; sensitivity to light|photophobia; sensitivity to sound|phonophobia; neck pain and stiffness; vertigo; spinning sensation; seizures|fits,convulsions; blackouts; loss of consciousness|LOC; confusion; memory loss; difficulty speaking|dysarthria; difficulty finding words|dysphasia,aphasia; slurred speech; weakness of one side of the body|hemiparesis; weakness of both legs|paraparesis; weakness of arms and legs; numbness; tingling|paraesthesia,pins and needles; burning sensation in feet; loss of sensation; tremors; involuntary movements; difficulty walking; unsteady walking; recurrent falls; facial droop; double vision|diplopia; blurred vision; sudden loss of vision; drooping of eyelid|ptosis; loss of bladder control; back pain with leg weakness; pain down the leg|sciatica; neck pain radiating to arm; muscle twitching; muscle cramps; restless legs; aura before headache; flashing lights before headache; difficulty swallowing food and liquids; sleepwalking; abnormal movements during sleep; transient weakness; transient loss of vision|amaurosis fugax"],
    ["Psychiatric", "low mood; loss of interest|anhedonia; anxiety; panic attacks; excessive worry; irritability; mood swings; hearing voices|auditory hallucinations; seeing things that are not there|visual hallucinations; fixed false beliefs|delusions; thoughts of self-harm; suicidal thoughts; poor concentration; social withdrawal; sleep disturbance; early morning waking; increased appetite; decreased need for sleep; aggressive behaviour; repetitive thoughts|obsessions; repetitive behaviours|compulsions; flashbacks; nightmares; hopelessness; tearfulness; craving for substances; withdrawal symptoms; excessive talking; excessive spending; fear of going out|agoraphobia; fear of social situations; muscle tension; feeling detached from surroundings|derealisation; feeling detached from self|depersonalisation"],
    ["Musculoskeletal", "joint pain|arthralgia; joint swelling; morning stiffness; back pain; low back pain|LBP; neck pain; shoulder pain; knee pain; hip pain; heel pain; muscle pain; muscle weakness; joint stiffness; limited joint movement; locking of joint; giving way of knee; swelling of small joints of hands; pain on walking; bone pain; limping; wrist pain; elbow pain; ankle pain; foot pain; hand numbness at night; difficulty climbing stairs; difficulty rising from a chair; jaw pain on chewing; pain on movement; history of trauma; history of fall; pain after injury; inability to bear weight; swelling after injury; deformity of limb; pain in multiple joints; pain in the small joints of the hand; pain worse in the morning; pain worse with activity; pain relieved by rest; night pain in bones"],
    ["Skin, hair and nails", "skin rash; itchy rash; red rash; blisters; skin peeling; dry skin; skin ulcer; non-healing wound; boils; skin lump; hair loss|alopecia; nail changes; skin darkening; skin lightening; sensitivity to sunlight|photosensitivity; hives|urticaria; scaly patches; skin pain; burning skin; swelling of lips; itching between fingers; itching worse at night; scalp itching; scalp flaking|dandruff; acne; warts; white patches on skin; pus-filled lesions; excessive hair growth; brittle nails; discoloured nails; bruising; swelling of eyelids; cracks in heels; itching of groin; itching of body folds; ring-shaped rash; rash on palms and soles; rash after medicine; rash with fever"],
    ["Ear, nose, throat and mouth", "ear pain|otalgia,earache; ear discharge|otorrhoea,otorrhea; hearing loss; ringing in the ears|tinnitus; blocked ear; itchy ear; facial pain; sinus pain; blocked nose; nose bleeding; toothache; bleeding gums; swollen gums; sore mouth; difficulty opening the mouth; voice change; lump in the neck; painful neck swelling; sore tongue; dry throat; burning in the throat; sensation of lump in the throat|globus; swollen tonsils; ear fullness; dizziness with hearing loss; mouth dryness; tongue pain; bad taste in mouth; tooth sensitivity; jaw swelling"],
    ["Eye", "eye pain; red eye; watery eyes; itchy eyes; eye discharge; sticky eyes; sensation of foreign body in eye; flashes of light; floaters; halos around lights; night blindness; gradual loss of vision; eyelid swelling; eye sensitivity to light; dry eyes; eye strain; difficulty reading small print; squint; headache with eye pain; double vision; eye injury; swelling around the eye; bulging eyes; sudden painless loss of vision; curtain-like shadow in vision; colour vision difficulty"],
    ["Endocrine and metabolic", "excessive hunger|polyphagia; excessive thirst|polydipsia; excessive urination|polyuria; tremor of hands; palpitations with sweating; thinning of hair; swelling in the neck|goitre; slow healing of wounds; recurrent infections; tingling in feet; galactorrhoea|milk discharge from breast; poor growth; delayed puberty; early puberty; weight gain with fatigue; weight loss with increased appetite; hair growth on face; muscle weakness in thighs; easy bruising; round face; stretch marks; excessive sweating; sweating at night; intolerance to cold; memory slowing; dry coarse skin; hoarse voice; shaking when hungry; sweating when hungry|hypoglycaemic symptoms; blurred vision with high sugar; fruity breath; bone pain with low calcium; tingling around the mouth; carpopedal spasm; muscle cramps in hands and feet"],
    ["Haematological and lymphatic", "easy bruising; bleeding gums; prolonged bleeding after cuts; nose bleeds; paleness; breathlessness with paleness; swollen glands|lymph node swelling; lumps in the neck; lumps in the armpit; lumps in the groin; recurrent infections; night sweats with weight loss; bone pain; craving for ice|pica; craving for non-food items|pica; heavy periods with tiredness; blood in stool with anaemia; yellow eyes with dark urine; painful swelling of joints with bleeding|haemarthrosis; fever with swollen glands; itching after bathing; dark urine in the morning; leg ulcers; pain crises"],
    ["Paediatric and neonatal", "poor feeding; refusal to feed; excessive crying; irritable child; not gaining weight; failure to thrive; delayed milestones; fast breathing in child; noisy breathing in child; convulsions in child; fever with rash in child; difficulty sucking; loose stools in child; vomiting in infant; passing less urine in child; sunken eyes in child; not playful; sleepy child; bedwetting in child; teething problems; pulling at ear; abdominal pain in child; barking cough in child; mouth sores in child; crying while passing urine; yellow baby|neonatal jaundice; umbilical discharge; sticky eye in newborn; poor suck in newborn; floppy baby; stiffness in baby; failure to pass meconium; delayed speech; poor school performance; hyperactivity; bed sharing worries; regression of milestones; refusal to walk; limping child; frequent colds in child; snoring in child; mouth breathing in child; not responding to sound; not making eye contact; poor appetite in child; abdominal swelling in child; blood in stool in child; worm infestation in child"],
    ["Infection and tropical medicine", "fever with headache and pain behind the eyes; fever with severe body and bone pain; fever with rash; fever with joint pain; fever with jaundice; fever with cough; fever with diarrhoea; fever with burning urine; fever with neck stiffness; fever with vomiting; fever with abdominal pain; fever with sore throat; fever with ear pain; fever with weight loss; fever with night sweats; fever after travel; fever after animal bite; fever with bleeding; fever with confusion; swelling around the ear; painful swelling with pus; pus discharge; recurrent boils; exposure to infected contact; contact with tuberculosis; contact with chickenpox; contact with measles; contact with COVID-19; mosquito bites; tick bite; unsafe water consumption; raw food consumption; unprotected sexual exposure; needle-stick injury; blood transfusion history"],
    ["Trauma and emergency", "head injury; loss of consciousness after injury; bleeding after injury; limb deformity after injury; inability to bear weight after injury; burn injury; insect sting; snake bite; dog bite; cat bite; poisoning|ingestion of poison; overdose of medicines; chemical exposure; electric shock; near drowning; heat exposure; cold exposure; foreign body in ear; foreign body in nose; foreign body in throat; foreign body in eye; fall from height; road traffic accident|RTA; assault; gunshot injury; stab injury; sports injury; crush injury; animal injury"]
  ];

  const SIGNS = [
    ["General examination", "pallor|anaemia sign,pale; jaundice|icterus,yellow sclera; cyanosis; central cyanosis; peripheral cyanosis; clubbing; koilonychia; leukonychia; splinter haemorrhages; generalised oedema|anasarca,edema; pedal oedema|pedal edema; pitting oedema; lymphadenopathy|LAP,swollen glands; generalised lymphadenopathy; dehydration; sunken eyes; dry mucous membranes; reduced skin turgor; febrile; hypothermia; thin build; cachexia; obesity; short stature; tall stature; distressed appearance; toxic appearance; drowsy; unresponsive; restless; sweating; hyperpyrexia; moon face|Cushingoid facies; puffy face; dehydrated; looks ill; anxious look; pain facies; tremulous; flushed face; malar flush; sallow complexion; dysmorphic features; hair loss; poor hygiene; foul smell on breath|foetor; fruity breath|ketotic breath; uraemic frost; muscle wasting; bilateral leg swelling"],
    ["Vital signs", "tachycardia|fast pulse,HR high; bradycardia|slow pulse,HR low; irregular pulse; irregularly irregular pulse|atrial fibrillation pulse; weak pulse; thready pulse; bounding pulse; collapsing pulse; low volume pulse; pulsus paradoxus; pulsus alternans; absent pulse; radio-femoral delay; unequal pulses; hypotension|low BP; hypertension|high BP; postural hypotension; wide pulse pressure; narrow pulse pressure; difference in blood pressure between arms; tachypnoea|fast breathing,RR high; bradypnoea|slow breathing; low oxygen saturation|hypoxia,low SpO2; fever|pyrexia; low temperature|hypothermia; delayed capillary refill|CRT delayed; raised blood sugar|hyperglycaemia; low blood sugar|hypoglycaemia; irregular breathing pattern; Cheyne-Stokes breathing; Kussmaul breathing; rapid shallow breathing; apnoea"],
    ["Cardiovascular", "raised jugular venous pressure|raised JVP,JVP; displaced apex beat; heaving apex beat; tapping apex beat; thrill; third heart sound|S3,gallop; fourth heart sound|S4; loud first heart sound|loud S1; loud second heart sound|loud P2,loud S2; soft heart sounds; murmur; systolic murmur; diastolic murmur; ejection systolic murmur|ESM; pansystolic murmur|PSM; mid-diastolic murmur|MDM; early diastolic murmur|EDM; continuous murmur; pericardial friction rub; carotid bruit; absent peripheral pulses; cold peripheries; peripheral oedema; sacral oedema; ascites with raised JVP; varicose veins; leg ulcers; calf tenderness; unilateral leg swelling; Homans sign positive; femoral bruit; pulsatile abdominal mass; absent dorsalis pedis pulse; Janeway lesions; Osler nodes; xanthelasma; corneal arcus; Kussmaul sign; hepatojugular reflux; muffled heart sounds; Beck triad; opening snap; click; split second heart sound; fixed split second heart sound; irregular heart sounds; apical impulse not palpable; right ventricular heave; left parasternal heave; peripheral cyanosis with cold limbs; capillary pulsation; Quincke sign; water-hammer pulse; Corrigan pulse; arterial bruit; venous ulcer; arterial ulcer; lipodermatosclerosis; dilated neck veins"],
    ["Respiratory", "increased respiratory rate; use of accessory muscles; intercostal recession; subcostal recession; tracheal deviation; reduced chest expansion; barrel chest; hyperresonant percussion; dull percussion; stony dull percussion; reduced breath sounds; absent breath sounds; bronchial breathing; wheeze; expiratory wheeze; inspiratory stridor; coarse crepitations|crackles,crepts; fine end-inspiratory crepitations; bilateral basal crepitations; rhonchi; pleural friction rub; reduced vocal resonance; increased vocal resonance; whispering pectoriloquy; prolonged expiration; pursed lip breathing; tripod position; paradoxical chest movement; flail chest; surgical emphysema|subcutaneous emphysema; chest wall tenderness; pectus excavatum; pectus carinatum; kyphoscoliosis; nicotine staining of fingers; flapping tremor|asterixis; hoarse voice; nasal flaring; cough on deep inspiration; sputum purulent; hyperinflated chest; Hoover sign; indrawing of chest; silent chest; grunting respiration; apnoeic spells; cyanosed lips; tachypnoea with accessory muscle use; unilateral reduced air entry; wet cough; harsh cough; productive cough observed; stridor at rest; crepitations in lower zones; crepitations in upper zones; reduced air entry in lower zone; tracheal tug"],
    ["Abdomen and hepatobiliary", "abdominal distension; abdominal tenderness|tender abdomen; epigastric tenderness; right hypochondrial tenderness; right iliac fossa tenderness|RIF tenderness; left iliac fossa tenderness|LIF tenderness; suprapubic tenderness; McBurney point tenderness; rebound tenderness; guarding; rigidity; board-like rigidity; Murphy sign positive; hepatomegaly; splenomegaly; hepatosplenomegaly|HSM; ascites; shifting dullness; fluid thrill; palpable abdominal mass; palpable kidney; renal angle tenderness|CVA tenderness; absent bowel sounds; hyperactive bowel sounds; tinkling bowel sounds; visible peristalsis; abdominal bruit; caput medusae; spider naevi|spider angioma; palmar erythema; gynaecomastia; testicular atrophy; umbilical hernia; inguinal hernia; incisional hernia; femoral hernia; abdominal scar; striae; Cullen sign; Grey Turner sign; Rovsing sign positive; psoas sign positive; obturator sign positive; palpable bladder; enlarged prostate on rectal examination|enlarged prostate on DRE; blood on rectal examination|blood on PR; empty rectum; faecal impaction; anal fissure; haemorrhoids|piles; perianal abscess; perianal fistula; rectal prolapse; hard irregular prostate; tender prostate; non-tender liver edge; tender hepatomegaly; firm liver edge; nodular liver; palpable gallbladder; Courvoisier sign; palpable spleen tip; visible veins on abdomen; divarication of recti; abdominal wall tenderness; Carnett sign positive; shifting dullness negative; distended abdomen with tympany; generalised abdominal tenderness; localised abdominal tenderness; mass in right iliac fossa; mass in left iliac fossa; mass in epigastrium; mass in suprapubic region"],
    ["Neurological", "altered level of consciousness; reduced Glasgow Coma Scale|reduced GCS,GCS; disorientation; neck stiffness|meningism,neck rigidity; Kernig sign positive; Brudzinski sign positive; papilloedema|papilledema; unequal pupils|anisocoria; fixed dilated pupil; pinpoint pupils; sluggish pupillary reaction; relative afferent pupillary defect|RAPD; nystagmus; ptosis; facial asymmetry; upper motor neuron facial palsy|UMN facial palsy; lower motor neuron facial palsy|LMN facial palsy,Bell palsy; tongue deviation; dysarthria; dysphasia; hemiparesis; hemiplegia; paraparesis; paraplegia; quadriparesis|tetraparesis; monoparesis; reduced muscle power; increased tone; spasticity; clasp-knife rigidity; lead-pipe rigidity; cogwheel rigidity; reduced tone|hypotonia; brisk reflexes|hyperreflexia; reduced reflexes|hyporeflexia; absent reflexes|areflexia; extensor plantar response|Babinski positive; clonus; ankle clonus; resting tremor; intention tremor; postural tremor; bradykinesia; ataxic gait; broad-based gait; high-stepping gait; shuffling gait; spastic gait; scissoring gait; Romberg sign positive; dysdiadochokinesia; past pointing; finger-nose incoordination; heel-shin incoordination; sensory loss; glove and stocking sensory loss; sensory level; reduced vibration sense; reduced proprioception; straight leg raise positive|SLR positive; foot drop; muscle wasting; fasciculations; Hoffmann sign positive; Tinel sign positive; Phalen sign positive; visual field defect; hemianopia; loss of corneal reflex; absent gag reflex; absent doll's eye reflex; decorticate posture; decerebrate posture; tonic-clonic movements; post-ictal state; aphasia; apraxia; neglect; horizontal gaze palsy; internuclear ophthalmoplegia; cranial nerve palsy; facial sensory loss; reduced hearing on one side; Weber test lateralised; Rinne test negative; tongue fasciculations; myotonia; wasting of small muscles of hand; claw hand; wrist drop; ulnar nerve palsy; median nerve palsy; radial nerve palsy; sciatic nerve tenderness; reduced ankle jerk; reduced knee jerk; reduced biceps jerk"],
    ["Musculoskeletal", "joint swelling; joint effusion; joint tenderness; reduced range of movement; crepitus; joint deformity; Heberden nodes; Bouchard nodes; swan neck deformity; ulnar deviation; boutonniere deformity; warm swollen joint; muscle tenderness; spinal tenderness; reduced lumbar flexion; scoliosis; kyphosis; lordosis; antalgic gait; Trendelenburg sign positive; Thomas test positive; McMurray test positive; anterior drawer test positive; Lachman test positive; valgus deformity; varus deformity; leg length discrepancy; bony tenderness; fracture; swelling over bone; open wound with bone exposure; abnormal mobility at fracture site; tenderness over greater trochanter; FABER test positive; Gower sign positive; painful arc; restricted shoulder movement; tennis elbow tenderness; golfer elbow tenderness; plantar fascia tenderness; Achilles tendon tenderness; Achilles tendon rupture sign; Thompson test positive; patellar tap positive; bulge sign positive; Finkelstein test positive; Phalen test positive; Tinel test positive; Spurling test positive; paraspinal muscle spasm; sacroiliac joint tenderness; reduced spinal movement; step deformity of spine; gibbus; flat feet|pes planus; high arch|pes cavus; hallux valgus; claw toes; genu valgum|knock knee; genu varum|bow legs; swollen calf; muscle contracture; Dupuytren contracture; trigger finger; ganglion; bursitis swelling; synovial thickening"],
    ["Skin, hair and nails", "macular rash; papular rash; maculopapular rash; vesicular rash; pustules; bullae; petechiae; purpura; ecchymosis; erythema; urticarial wheals; scaling; plaques; silvery scales; excoriations; lichenification; skin ulcer; chronic ulcer; abscess; cellulitis; erythema nodosum; erythema multiforme; butterfly rash|malar rash; heliotrope rash; Gottron papules; alopecia areata; hirsutism; acanthosis nigricans; vitiligo; hyperpigmentation; hypopigmentation; scabies burrows; head lice nits; ringworm lesion|tinea; nail pitting; onycholysis; paronychia; striae; xanthoma; neurofibromas; café-au-lait spots; spider telangiectasia; telangiectasia; lipoma; cyst; wart; keloid; pressure sore; bruising; scar; burns; erythematous plaque; target lesions; Nikolsky sign positive; Koebner phenomenon; Auspitz sign; molluscum contagiosum; impetigo crusts; honey-coloured crusts; furuncle; carbuncle; herpes zoster rash|shingles; herpes labialis; vesicles in dermatomal distribution; skin tag; seborrhoeic keratosis; actinic keratosis; basal cell lesion; pigmented lesion; mole change; livedo reticularis; dry cracked skin; xerosis; ichthyosis; psoriatic plaques; eczema patches; contact dermatitis; nappy rash; cradle cap; pitted nails; ingrown toenail; fungal nail infection; clubbed nails; Beau lines; Terry nails; blue nails; yellow nails; black eschar"],
    ["Ear, nose, throat and mouth", "tonsillar enlargement; tonsillar exudate; pharyngeal erythema|congested throat; post-nasal discharge; nasal polyps; deviated nasal septum; nasal mucosal oedema; epistaxis; sinus tenderness; perforated tympanic membrane; bulging tympanic membrane; red tympanic membrane; wax in ear canal; discharge from ear; mastoid tenderness; cervical lymphadenopathy; goitre; thyroid nodule; neck mass; thyroglossal cyst; oral thrush|oral candidiasis; mouth ulcers; gum hypertrophy; gingivitis; dental caries; leukoplakia; glossitis; angular stomatitis; cheilitis; Koplik spots; strawberry tongue; coated tongue; trismus; peritonsillar swelling; uvula deviation; pharyngeal membrane; stridor; hoarse voice; nasal obstruction; nasal discharge; nasal crusting; septal perforation; facial swelling; parotid swelling; submandibular swelling; ranula; tongue ulcer; tongue lump; cleft palate; high arched palate; tonsillolith; ear canal swelling; pinna swelling; tragus tenderness; pinna tenderness; cholesteatoma; retracted tympanic membrane; fluid level behind tympanic membrane; foreign body in ear; foreign body in nose; epistaxis from Little area"],
    ["Eye", "red eye; conjunctival injection; conjunctival pallor; conjunctival suffusion; subconjunctival haemorrhage; icteric sclera; corneal opacity; corneal ulcer; hypopyon; cataract; reduced visual acuity; proptosis|exophthalmos; lid lag; chemosis; ptosis; entropion; ectropion; stye|hordeolum; chalazion; pterygium; pinguecula; arcus senilis; xanthelasma; Kayser-Fleischer ring; Bitot spots; keratomalacia; squint|strabismus; limited eye movements; afferent pupillary defect; irregular pupil; mid-dilated fixed pupil; hyphaema; vitreous haemorrhage; retinal haemorrhage; hard exudates; soft exudates; cotton wool spots; neovascularisation; arteriovenous nipping; optic disc pallor; optic disc cupping; papilloedema; retinal detachment; macular oedema; absent red reflex; leukocoria; blepharitis; conjunctival discharge; eyelid swelling; lacrimal sac swelling; dry eye signs; corneal abrasion; fluorescein uptake; ciliary flush; shallow anterior chamber; raised intraocular pressure; hard eyeball"],
    ["Endocrine and metabolic", "goitre; diffuse goitre; nodular goitre; exophthalmos; lid retraction; fine tremor; warm moist skin; dry coarse skin; delayed relaxation of reflexes; puffy face; moon face; buffalo hump; central obesity; purple striae; acanthosis nigricans; hirsutism; gynaecomastia; signs of hypogonadism; palmar crease pigmentation; acromegalic features; diabetic foot ulcer; neuropathic foot; Charcot foot; loss of ankle jerks; diabetic retinopathy; thin skin; easy bruising; proximal muscle weakness; carpopedal spasm; Chvostek sign positive; Trousseau sign positive; thyroid bruit; pretibial myxoedema; thyroid acropachy; hyperreflexia with tremor; slow pulse with dry skin; loss of lateral eyebrows; vitiligo with thyroid disease; virilisation; delayed puberty signs; Tanner stage abnormal; ketotic breath; dehydration with deep breathing; skin tags; lipodystrophy at injection sites; necrobiosis lipoidica; xanthomata; tendon xanthoma; calcific deposits; short fourth metacarpal; webbed neck; low hairline"],
    ["Haematological", "pallor; petechiae; purpura; bruising; lymphadenopathy; splenomegaly; hepatomegaly; gum hypertrophy; gum bleeding; jaundice; koilonychia; glossitis; frontal bossing; sternal tenderness; bone tenderness; mucosal bleeding; haemarthrosis; joint swelling in bleeding disorder; leg ulcers; skin infiltration; mouth ulcers with neutropenia; plethoric face; conjunctival pallor; tongue pallor; palmar crease pallor; flapping tremor with anaemia; systolic flow murmur with anaemia; retinal haemorrhages with anaemia; generalised lymph node enlargement; matted lymph nodes; hard fixed lymph nodes; tender lymph nodes; supraclavicular node enlargement; Virchow node; axillary lymphadenopathy; inguinal lymphadenopathy; splenic tenderness; massive splenomegaly; hepatosplenomegaly with lymphadenopathy; petechiae on palate; skin pallor with jaundice"],
    ["Obstetric and gynaecological", "pregnant uterus; fundal height greater than dates; fundal height less than dates; fetal heart not heard; abnormal fetal heart rate; abnormal fetal lie; breech presentation; cervical dilatation; bleeding per vaginum|PV bleeding; cervical motion tenderness|cervical excitation; adnexal mass; adnexal tenderness; enlarged uterus; vaginal discharge on speculum; cervical erosion; cervical polyp; cervical growth; breast lump; nipple retraction; peau d'orange; axillary lymphadenopathy; engorged breast; swelling of feet in pregnancy; raised blood pressure in pregnancy; proteinuria in pregnancy; reduced liquor; polyhydramnios; fetal movements not felt; uterine contractions; ruptured membranes; cord prolapse; retained products; uterine tenderness; subinvolution; wound infection after caesarean; perineal tear; vulval ulcer; vulval swelling; vaginal prolapse|cystocele,rectocele; uterine prolapse; ovarian cyst; fibroid uterus; tender pelvic mass; pelvic tenderness; vaginal bleeding on touch; nipple discharge; breast tenderness; breast abscess; mastitis; abnormal secondary sexual characters"],
    ["Urological and genital", "scrotal swelling; hydrocele; varicocele; testicular tenderness; absent testis in scrotum|undescended testis; phimosis; paraphimosis; hypospadias; urethral discharge; palpable bladder; enlarged prostate; hard irregular prostate; tender prostate; inguinal swelling; balanitis; genital ulcer; genital warts; penile lesion; epididymal tenderness; testicular lump; high-riding testis; absent cremasteric reflex; Prehn sign; transillumination positive; scrotal erythema; painful erection|priapism; Peyronie plaque; foreskin adhesion; urethral meatal stenosis; renal angle tenderness; loin mass; suprapubic swelling; suprapubic tenderness; catheter present; urine leak; stoma present; blood at urethral meatus; perineal bruising; labial adhesion"],
    ["Paediatric and neonatal", "bulging fontanelle; sunken fontanelle; poor eye contact; reduced interaction; hypotonia in infant; hypertonia in infant; weak cry; high-pitched cry; poor suck; dehydration signs in child; chest indrawing; subcostal recession; intercostal recession; nasal flaring; grunting; head bobbing; central cyanosis in child; delayed capillary refill in child; pallor in child; wasting; bilateral pedal oedema; visible severe wasting; delayed developmental response; abnormal primitive reflexes; hip click; limited hip abduction; positive Ortolani test; positive Barlow test; low weight for age; short for age; low mid-upper arm circumference|low MUAC; delayed dentition; rachitic rosary; Harrison sulcus; bowing of legs; craniotabes; frontal bossing in child; cephalohaematoma; neonatal jaundice; umbilical sepsis; cleft lip; cleft palate; tongue tie; imperforate anus; absent red reflex in infant; squint in infant; abnormal gait in child; developmental delay; abnormal head size; microcephaly; macrocephaly; plagiocephaly; Down syndrome features; single palmar crease; webbed neck in child; ambiguous genitalia; undescended testis in infant; inguinal hernia in infant; umbilical hernia in infant; hepatosplenomegaly in infant; abnormal heart murmur in infant; femoral pulses absent in infant; poor perfusion in infant; lethargic infant; floppy infant; irritable infant; high-pitched cry in infant; sunken eyes in infant; skin pinch goes back slowly; tears absent while crying; thirst drinking eagerly; unable to drink"],
    ["Emergency and critical care", "airway obstruction; absent breathing; gasping; unresponsive to voice; unresponsive to pain; GCS less than 8; shock; cold clammy skin; mottled skin; weak rapid pulse; hypotension with tachycardia; no pulse; cardiac arrest; active bleeding; haemorrhagic shock; tension pneumothorax signs; cardiac tamponade signs; anaphylaxis signs; facial swelling with wheeze; urticaria with hypotension; burns more than 20 percent body surface; inhalation injury signs; singed nasal hairs; carbonaceous sputum; hypothermia with confusion; heat stroke signs; hot dry skin with confusion; dilated pupils after overdose; pinpoint pupils with drowsiness; excess salivation with pinpoint pupils; garlic odour on breath; kerosene odour on breath; cherry-red skin; snake bite fang marks; local swelling after snake bite; bleeding after snake bite; ptosis after snake bite; neurotoxic signs; spinal injury signs; open fracture; pelvic instability; flail segment; expanding haematoma; scalp haematoma; Battle sign; raccoon eyes; CSF leak from nose; CSF leak from ear; hemotympanum; impaled object; dislocated joint; compartment syndrome signs; pain on passive stretch; cold pulseless limb; amputated part"]
  ];

  const STOP = new Set(["of", "in", "on", "the", "and", "with", "to", "a", "at", "for", "after", "before", "from", "by"]);
  const compact = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const norm = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function parse(groups) {
    const seen = new Set(), out = [], systems = [];
    groups.forEach(([sys, str]) => {
      systems.push(sys);
      str.split(";").forEach(raw => {
        raw = raw.trim();
        if (!raw) return;
        const cut = raw.indexOf("|");
        const term = (cut < 0 ? raw : raw.slice(0, cut)).trim();
        const alias = cut < 0 ? [] : raw.slice(cut + 1).split(",").map(x => x.trim()).filter(Boolean);
        const key = term.toLowerCase();
        if (!term || seen.has(key)) return;
        seen.add(key);
        const words = key.split(/[^a-z0-9]+/).filter(Boolean);
        out.push({
          term, key, sys, alias,
          aliasL: alias.map(norm),
          aliasC: alias.map(compact),
          words,
          ini: words.map(w => w[0]).join(""),
          ini2: words.filter(w => !STOP.has(w)).map(w => w[0]).join("")
        });
      });
    });
    return { items: out, systems };
  }

  const DATA = { symptom: parse(SYMPTOMS), sign: parse(SIGNS) };

  // Lower score = better match. -1 = no match.
  function score(it, q, qc) {
    if (it.key === q) return 0;
    for (let i = 0; i < it.alias.length; i++) {
      if (it.aliasL[i] === q || (qc && it.aliasC[i] === qc)) return 0;
    }
    if (it.key.startsWith(q)) return 1;
    for (const a of it.aliasL) if (a.startsWith(q)) return 2;
    if (qc.length >= 2 && (it.ini.startsWith(qc) || it.ini2.startsWith(qc))) return 3;
    if (it.words.some(w => w.startsWith(q))) return 4;
    for (const a of it.aliasL) if (a.split(/[^a-z0-9]+/).some(w => w && w.startsWith(q))) return 4.5;
    if (q.length >= 3 && it.key.includes(q)) return 5;
    return -1;
  }

  function search(type, rawQuery, system) {
    const q = norm(rawQuery), qc = compact(rawQuery);
    const pool = DATA[type].items.filter(it => !system || it.sys === system);
    if (!q) return system ? pool.slice(0, 60).map(it => ({ it, s: 9 })) : [];
    const hits = [];
    for (const it of pool) {
      const s = score(it, q, qc);
      if (s >= 0) hits.push({ it, s });
    }
    hits.sort((a, b) => a.s - b.s || a.it.key.length - b.it.key.length || a.it.key.localeCompare(b.it.key));
    return hits.slice(0, 30);
  }

  function why(h, rawQuery) {
    const q = norm(rawQuery), qc = compact(rawQuery);
    if (h.s === 0 && h.it.key !== q) {
      const i = h.it.aliasL.findIndex((a, k) => a === q || a.replace(/[^a-z0-9]/g, "") === qc || h.it.aliasC[k] === qc);
      return "Abbreviation: " + (h.it.alias[i] || rawQuery.toUpperCase());
    }
    if (h.s === 2) return "Also called: " + h.it.alias.find(a => norm(a).startsWith(q));
    if (h.s === 3) return "Initials: " + rawQuery.toUpperCase();
    return "";
  }

  // ---- UI ----
  const $ = (sel, root = document) => root.querySelector(sel);
  const chosen = { symptom: new Set(), sign: new Set() };
  const panels = [];

  function addStyles() {
    if ($("#mai-ss-style")) return;
    const st = document.createElement("style");
    st.id = "mai-ss-style";
    st.textContent = `
      .mai-ss-meta{font-size:12px;color:#64748b;margin:4px 0 10px;line-height:1.5}
      .mai-ss-tools{display:flex;gap:8px;align-items:center;margin-bottom:8px}
      .mai-ss-tools select{flex:1;min-width:0;border:1px solid #cbd8df;border-radius:10px;padding:10px;font:inherit;background:#fff}
      .mai-ss-search{position:relative}
      .mai-ss-search input{width:100%;box-sizing:border-box;border:1px solid #cbd8df;border-radius:10px;padding:12px;font:inherit}
      .mai-ss-results{display:none;position:absolute;z-index:200;left:0;right:0;top:100%;margin-top:3px;max-height:300px;overflow:auto;background:#fff;border:1px solid #cbd8df;border-radius:10px;box-shadow:0 10px 24px #18384b30}
      .mai-ss-results .mai-ss-head{font-size:11px;color:#6d8287;padding:6px 10px}
      .mai-ss-results button{display:block;width:100%;text-align:left;background:#fff;border:0;border-bottom:1px solid #edf1f4;padding:9px 11px;color:#173b4c;font-weight:600;cursor:pointer;border-radius:0}
      .mai-ss-results button small{display:block;font-weight:400;color:#6d8287;font-size:11px;margin-top:1px}
      .mai-ss-results button.on,.mai-ss-results button:hover{background:#e3f4f1}
      .mai-ss-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;min-height:28px}
      .mai-ss-tag{border:1px solid #cfe2e1;background:#edf8f6;color:#145b58;border-radius:20px;padding:6px 10px;font-size:12px;cursor:pointer}
      .mai-ss-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
      .mai-ss-actions button{border:0;border-radius:8px;padding:9px 12px;background:#e8f1f5;color:#21495e;font-weight:700;cursor:pointer}
      .mai-ss-actions button.mai-ss-add{background:#087e82;color:#fff}
      .mai-ss-status{font-size:12px;color:#087e82;margin-top:6px;min-height:16px}
    `;
    document.head.appendChild(st);
  }

  function buildPanel(type) {
    const isSym = type === "symptom";
    const sec = document.createElement("section");
    sec.className = "panel mai-ss-panel";
    sec.id = isSym ? "mai-symptoms-panel" : "mai-signs-panel";
    sec.dataset.ssType = type;
    const count = DATA[type].items.length;
    sec.innerHTML = `
      <div class="panel-head"><h2>${isSym ? "Symptoms (patient complaints)" : "Signs (examination findings)"}</h2></div>
      <p class="mai-ss-meta">${isSym
        ? "Type a few letters or initials, such as SOB, CP, PND or LOW, and tap the full term. Add only what the patient reports. Chosen symptoms are written into HPI."
        : "Type a few letters or initials, such as JVP, GCS, RAPD or SLR, and tap the full term. Add only what you actually find. Chosen signs are written into O/E."}
        ${count} terms available.</p>
      <div class="mai-ss-tools"><select aria-label="Filter by body system"><option value="">All systems</option>${DATA[type].systems.map(s => `<option>${esc(s)}</option>`).join("")}</select></div>
      <div class="mai-ss-search">
        <input type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${isSym ? "Search symptoms or type initials..." : "Search signs or type initials..."}" aria-label="${isSym ? "Search symptoms" : "Search signs"}">
        <div class="mai-ss-results" role="listbox"></div>
      </div>
      <div class="mai-ss-tags" aria-live="polite"></div>
      <div class="mai-ss-actions">
        <button type="button" class="mai-ss-add">Add selected to ${isSym ? "HPI" : "O/E"}</button>
        <button type="button" class="mai-ss-clear">Clear selection</button>
      </div>
      <div class="mai-ss-status" aria-live="polite"></div>`;
    return sec;
  }

  function wire(sec, type, target) {
    const input = $("input", sec), results = $(".mai-ss-results", sec), tags = $(".mai-ss-tags", sec);
    const sel = $("select", sec), status = $(".mai-ss-status", sec);
    const set = chosen[type];
    let rows = [], act = -1;

    const hide = () => { results.style.display = "none"; act = -1; };
    function renderTags() {
      tags.innerHTML = [...set].map(t => `<button type="button" class="mai-ss-tag" data-remove="${esc(t)}" title="Remove">${esc(t)} ×</button>`).join("");
    }
    function pick(term) {
      if (!term) return;
      set.add(term);
      input.value = "";
      hide();
      renderTags();
      status.textContent = "";
      // Keep the four-card pathway synchronized immediately after a symptom is selected.
      if (type === "symptom" && window.MAI_PATHWAY) {
        try { window.MAI_PATHWAY.setFromTerms([...set]); } catch (e) { console.error(e); }
      }
      input.focus();
    }
    function draw() {
      const raw = input.value;
      const hits = search(type, raw, sel.value);
      rows = hits.map(h => ({ term: h.it.term, note: why(h, raw), sys: h.it.sys }));
      const typed = raw.trim();
      let html = "";
      if (hits.length) html += `<div class="mai-ss-head">${hits.length} ${type === "symptom" ? "symptom" : "sign"}${hits.length > 1 ? "s" : ""} found${typed ? " for “" + esc(typed) + "”" : ""}</div>`;
      html += rows.map((r, i) => `<button type="button" data-i="${i}">${esc(r.term)}<small>${[r.note, r.sys].filter(Boolean).map(esc).join(" · ")}</small></button>`).join("");
      if (typed && !rows.some(r => r.term.toLowerCase() === typed.toLowerCase())) {
        html += `<button type="button" data-custom="1">Add “${esc(typed)}” as typed<small>Not in the list</small></button>`;
      }
      if (!html) { hide(); return; }
      results.innerHTML = html;
      results.style.display = "block";
      act = -1;
    }
    input.addEventListener("input", draw);
    input.addEventListener("focus", () => { if (sel.value || input.value.trim()) draw(); });
    sel.addEventListener("change", () => { draw(); input.focus(); });
    results.addEventListener("mousedown", e => e.preventDefault());
    results.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.custom) pick(input.value.trim());
      else pick(rows[Number(b.dataset.i)]?.term);
    });
    input.addEventListener("keydown", e => {
      const btns = [...results.querySelectorAll("button")];
      const open = results.style.display === "block" && btns.length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!open) return;
        e.preventDefault();
        act = e.key === "ArrowDown" ? Math.min(act + 1, btns.length - 1) : Math.max(act - 1, 0);
        btns.forEach((b, i) => b.classList.toggle("on", i === act));
        btns[act]?.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        if (!open) return;
        e.preventDefault();
        (btns[act >= 0 ? act : 0]).click();
      } else if (e.key === "Escape") hide();
    });
    document.addEventListener("click", e => { if (!sec.contains(e.target)) hide(); });
    tags.addEventListener("click", e => {
      const b = e.target.closest("[data-remove]");
      if (!b) return;
      set.delete(b.dataset.remove);
      renderTags();
      if (type === "symptom" && window.MAI_PATHWAY) {
        try { window.MAI_PATHWAY.setFromTerms([...set]); } catch (e) { console.error(e); }
      }
    });
    $(".mai-ss-clear", sec).addEventListener("click", () => { set.clear(); renderTags(); status.textContent = ""; if (type === "symptom" && window.MAI_PATHWAY) window.MAI_PATHWAY.setFromTerms([]); });
    $(".mai-ss-add", sec).addEventListener("click", () => {
      const el = document.getElementById(target);
      if (!el) { status.textContent = "Could not find the " + (type === "symptom" ? "HPI" : "O/E") + " box."; return; }
      const vals = [...set];
      if (!vals.length) { status.textContent = "Choose at least one item first."; return; }
      const prefix = type === "symptom" ? "Additional symptoms: " : "Clinical signs: ";
      const lines = el.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      const line = prefix + vals.join("; ");
      const at = lines.findIndex(l => l.startsWith(prefix));
      if (at >= 0) lines[at] = line; else lines.push(line);
      el.value = lines.join("\n");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      status.textContent = vals.length + " item" + (vals.length > 1 ? "s" : "") + " added to " + (type === "symptom" ? "HPI." : "O/E.");
      if (type === "symptom" && window.MAI_PATHWAY) {
        try {
          const n = window.MAI_PATHWAY.setFromTerms(vals).length;
          if (n) status.textContent += " 4-card pathway updated.";
        } catch (e) { console.error(e); }
      }
    });
    sec._reset = () => { set.clear(); renderTags(); input.value = ""; hide(); status.textContent = ""; };
  }

  // The app shows/hides its own panels by tab; mirror the "Symptoms" tab (3rd tab) for ours.
  function syncVisibility() {
    const sub = document.querySelector('#prescriptionsSubnav [data-clinic-tab="3"]');
    const on = sub ? sub.classList.contains("on") : true;
    panels.forEach(p => { p.style.display = on ? "" : "none"; });
  }

  function init() {
    const symInput = document.getElementById("symptomSearch");
    const hpi = document.getElementById("hpiInput");
    const exam = document.getElementById("examText");
    if (!symInput || !hpi || !exam || document.getElementById("mai-symptoms-panel")) return;
    addStyles();
    const anchor = symInput.closest(".card") || symInput.closest("section");
    if (!anchor) return;
    const symPanel = buildPanel("symptom"), signPanel = buildPanel("sign");
    anchor.insertAdjacentElement("afterend", symPanel);
    symPanel.insertAdjacentElement("afterend", signPanel);
    wire(symPanel, "symptom", "hpiInput");
    wire(signPanel, "sign", "examText");
    panels.push(symPanel, signPanel);

    const nav = document.getElementById("clinicSidebar") || document.getElementById("tabs");
    if (nav) new MutationObserver(syncVisibility).observe(nav, { attributes: true, subtree: true, attributeFilter: ["class"] });
    syncVisibility();

    // New prescription / clear patient data also reset these selections.
    document.addEventListener("click", e => {
      if (e.target.closest("#newCase,#clearAllPatientData")) panels.forEach(p => p._reset && p._reset());
    });
  }

  window.MAI_SS = { counts: { symptoms: DATA.symptom.items.length, signs: DATA.sign.items.length }, search };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
  }
})();
