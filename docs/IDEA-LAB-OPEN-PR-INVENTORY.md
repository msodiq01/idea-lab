# IDEA LAB — Ochiq Pull Request inventari

Tekshiruv sanasi: 2026-12-17
Repository: msodiq01/idea-lab
Tekshiruv natijasi: 68 ta ochiq PR.

Ochiq PR mavjudligi undagi kod production’da bor yoki tayyor degani emas. Draft PRlar ham avtomatik birlashtirilmaydi.

## Education — asosiy integratsiya zanjiri

| PR | Vazifa | Base branch | Head branch | Holat |
|---:|---|---|---|---|
| #254 | Education ochiq kirish sahifasi | main | feat/education-open-entry | Draft |
| #255 | Fanlar taksonomiyasi | feat/education-open-entry | feat/education-subject-catalog | Draft |
| #256 | Ochiq ustozlar katalogi arxitekturasi | feat/education-subject-catalog | feat/education-public-teacher-catalog-design | Draft |
| #257 | Ochiq ustoz profili proyeksiyasi | feat/education-public-teacher-catalog-design | feat/education-public-teacher-projection | Draft |
| #258 | Moderator roli preflight | feat/education-public-teacher-projection | feat/education-moderator-role-preflight | Draft |
| #259 | O‘qituvchi profilini to‘ldirish oqimi | feat/education-moderator-role-preflight | feat/education-teacher-profile-flow-spec | Draft |
| #260 | O‘qituvchi kabineti shell/nav shartnomasi | feat/education-teacher-profile-flow-spec | feat/education-teacher-cabinet-shell-spec | Draft |
| #261 | O‘qituvchi profil formasi preview | feat/education-teacher-cabinet-shell-spec | feat/education-teacher-profile-form-preview | Draft |
| #262 | Staging preflight runbook | feat/education-teacher-profile-form-preview | feat/education-staging-preflight-runbook | Draft |
| #263 | Fan tanlash shartnomasi | feat/education-teacher-cabinet-shell-spec | feat/education-teacher-subject-selection | Draft |
| #264 | Fan katalogi RPC | feat/education-teacher-subject-selection | feat/education-public-subject-catalog-rpc | Draft |
| #265 | Fan tanlash interfeysi | feat/education-public-subject-catalog-rpc | feat/education-teacher-subject-selector-ui | Draft |
| #266 | Til tanlash | feat/education-teacher-subject-selector-ui | feat/education-teacher-language-selector | Draft |
| #267 | Dars formatlari | feat/education-teacher-language-selector | feat/education-teacher-lesson-formats | Draft |
| #268 | Haftalik jadval | feat/education-teacher-lesson-formats | feat/education-teacher-weekly-availability | Draft |
| #269 | O‘qituvchi profilini ko‘rib chiqish preview | feat/education-teacher-weekly-availability | feat/education-teacher-profile-review | Draft |
| #270 | Staging tayyorgarlik hujjati | feat/education-teacher-profile-review | docs/education-staging-readiness-runbook | Draft |
| #271 | O‘quvchi profili va kabineti | feat/education-teacher-profile-review | feat/education-student-profile-contract | Draft |
| #272 | Ustozlar bozori, bepul sinov darslari, video moderation | feat/education-student-profile-contract | feat/idea-lab-global-foundation | Draft |

#254–#272 stacked zanjir. Har bir PR oldingi branchga bog‘liq; ularni main’ga tartibsiz merge qilish mumkin emas. #272 — faol integratsiya uchi. CI run #50026733066 uchala job bo‘yicha muvaffaqiyatli tugagan.

## Education — alohida yoki vaqtincha park qilingan

| PR | Vazifa | Base | Head | Holat |
|---:|---|---|---|---|
| #273 | Teacher profile preview rebased | feat/education-teacher-cabinet-shell-spec | fix/education-teacher-profile-preview-rebased | Draft, park qilingan |
| #245 | Live classroom arxitektura hujjati | main | education-live-classroom-architecture | Draft |
| #247 | Ustoz intro video foundation | main | feat/education-youtube-intro-videos | Draft |
| #248 | Education chap navigatsiya | feat/education-youtube-intro-videos | feat/education-sidebar-navigation | Draft |
| #249 | Individual/guruh dars sessiyalari | feat/education-sidebar-navigation | feat/education-live-sessions-management | Draft |
| #250 | LiveKit token gateway | feat/education-live-sessions-management | feat/education-livekit-token-gateway | Draft |
| #251 | LiveKit sinfxona UI | feat/education-livekit-token-gateway | feat/education-live-classroom-ui | Draft |
| #252 | Education browser script syntax testlari | feat/education-live-classroom-ui | test/education-page-runtime-syntax | Draft |
| #253 | Discovery-first Education entry | feat/education-live-classroom-ui | feat/education-discovery-first-entry | Draft |

LiveKit zanjiri alohida saqlanadi; hozircha asosiy Education integratsiyasiga qo‘shilmaydi.

## Career — alohida tekshiriladigan PRlar

| PR | Vazifa | Head branch | Holat |
|---:|---|---|---|
| #154 | Vakansiya formasi preview va maosh ko‘rsatmasi | career-vacancy-preview-20261127 | Ochiq |
| #155 | Takroriy vakansiya yuborishni to‘xtatish va draft | career-vacancy-draft-guard-20261127 | Ochiq |
| #156 | Vakansiya formasi validatsiyasi | career-vacancy-field-validation-20261127 | Ochiq |
| #157 | Ish beruvchi vakansiyasini tahrirlash RPC | career-employer-edit-vacancy-20261127 | Ochiq |
| #163 | Vakansiya moderation safety checklist | moderation-vacancy-checklist-20261127 | Draft |
| #164 | Moderator UI vakansiya checklisti | moderator-vacancy-checklist-ui-20261127 | Draft |
| #168 | Ish beruvchi vakansiya yaratish ruxsatlari | fix-job-post-column-insert-grants-20261127 | Draft |
| #193 | Ish beruvchi va ish izlovchi UX redesign | redesign/career-employer-seeker-premium | Draft |
| #205 | Ishga ariza xatolarini ko‘rsatish | fix/job-application-error-feedback | Ochiq |
| #206 | Ochiq e’lonlar ro‘yxati | feature/oleks-public-listing | Ochiq |
| #240 | Global Career homepage kampaniyasi | global-campaign-homepage | Draft |
| #241 | Vakansiya manba yorliqlari va ish beruvchi tasdig‘i | career-first-improvements | Draft |

Career PRlarining o‘zaro bog‘liqligi va amaldagi asosiy kod bilan farqi keyingi auditda aniqlanadi. Ular Education branchiga qo‘shilmaydi.

## Asosiy main’ga yo‘naltirilgan boshqa ochiq PRlar

| PR | Vazifa | Head branch | Holat |
|---:|---|---|---|
| #68 | Core RLS ikki foydalanuvchi staging qabul rejasi | test/core-rls-two-user-staging-plan | Ochiq |
| #67 | Core RLS ikki foydalanuvchi qabul testlari | test/core-rls-two-user-acceptance | Ochiq |
| #99 | Supabase backend arxitektura hujjati | docs/supabase-idea-app-backend-plan | Draft |
| #102 | Backend rollout readiness | chore/backend-rollout-gates | Draft |
| #104 | Ichki dashboard live Supabase ma’lumoti | fix/internal-dashboard-live-data | Draft |
| #106 | Auth email xatolari uchun Uzbek yo‘riqnoma | fix/auth-provider-error-guidance | Ochiq |
| #107 | Foreign key indekslari | perf/add-missing-foreign-key-indexes | Draft |
| #108 | Homepage va project creation yangilanishi | feat/home-project-form-refresh | Draft |
| #109 | Least-privilege API grantlar | fix/idea-app-least-privilege-grants | Draft |
| #120 | Daromad va barqarorlik modeli | docs/revenue-sustainability-model | Ochiq |
| #121 | Real-world readiness roadmap | docs/real-world-readiness-roadmap | Ochiq |
| #122 | Neon command-center landing redesign | design/neon-command-center | Ochiq |
| #123 | Dashboard neon analytics dizayni | design/dashboard-neon-analytics | Ochiq |
| #124 | Project catalog neon dizayni | design/project-catalog-neon | Ochiq |
| #125 | Teams va Career neon UI | design/teams-neon-collaboration | Ochiq |
| #126 | Organization center neon UI | design/organization-center-neon | Ochiq |
| #127 | Resource catalog neon UI | design/resources-neon | Ochiq |
| #128 | Investor center neon UI | design/investor-center-neon | Ochiq |
| #129 | Neon UI design system hujjati | docs/neon-ui-design-system | Ochiq |
| #130 | Homepage accessibility va reduced motion | fix/home-accessibility-motion | Ochiq |
| #131 | Global navigation shell | feat/global-shell-polish | Ochiq |
| #132 | Homepage SEO metadata | fix/home-page-seo-metadata | Ochiq |
| #134 | Dashboard local project DOM rendering | fix/dashboard-local-project-dom-rendering | Ochiq |
| #135 | Project card rendering safety test | test/projects-rendering-safety-contract | Ochiq |
| #137 | AI Intelligence project analysis | feat/v0.9-ai-intelligence | Ochiq |
| #140 | Hybrid Innovation design foundation | design/hybrid-system-foundation | Ochiq |
| #141 | Netlify preview sinovi | netlify-preview-test | Ochiq |
| #153 | Private invite RPC migration sync | sync-private-invite-rpc-20261127 | Ochiq |

## Boshqaruv qarori

1. Education bo‘yicha yagona faol integratsiya: #272 head branch.
2. #273 — park qilingan, faqat kerakli farqlarini ko‘rib chiqish uchun.
3. LiveKit (#247–#253) — alohida navbat.
4. Career (#154–#168, #193, #205–#206, #240–#241) — alohida navbat.
5. Qolgan PRlar funksional auditdan keyin: qabul qilish, boshqa PRga ko‘chirish yoki yopish tavsiyasi. Hech biri avtomatik yopilmaydi yoki merge qilinmaydi.
6. Ushbu inventar PRlar ro‘yxati; production’da mavjud funksiyalar ro‘yxati emas. Production funksiyalarini alohida live QA bilan tekshirish kerak.
