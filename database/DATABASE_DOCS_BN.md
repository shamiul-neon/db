# Expensio — ডাটাবেজ পূর্ণাঙ্গ ডকুমেন্টেশন (Bangla Documentation)

এই ডকুমেন্টেশনে **Expensio** প্রজেক্টের MySQL ডাটাবেজের সম্পূর্ণ স্ট্রাকচার, টেবিলসমূহ, বিজনেজ লজিক (Triggers, Stored Procedures, Views) এবং ব্যবহারের নিয়ম বিস্তারিত আলোচনা করা হয়েছে।

---

## 📌 ১. প্রজেক্ট ও ডাটাবেজ পরিচিতি

**Expensio** হলো একটি ট্যুর এক্সপেন্স ও গ্রুপ বাজেট ম্যানেজমেন্ট প্ল্যাটফর্ম। এটি বন্ধুদের সাথে ট্যুরে গেলে খরচের হিসাব রাখা, অটোমেটিক বিল ভাগ করা (Expense Splitting), বকেয়া মেটানো (Due Settlement) এবং প্রিমিয়াম বিজনেসের ইনভেস্টমেন্ট ও লাভ ট্র্যাকিংয়ের সুবিধা দেয়।

* **Database Engine:** MySQL 8.0+ / InnoDB
* **Database Name:** `expensio_db`
* **Character Set:** `utf8mb4` (বাংলা টেক্সট ও ইউনিভার্সাল ক্যারেক্টার সাপোর্টের জন্য)
* **Normalization Standard:** Third Normal Form (3NF)

---

## 🚀 ২. সেটআপ গাইড ও রান করার ধারাবাহিকতা (Execution Order)

ডাটাবেজ সঠিকভাবে তৈরি করতে নিচের ফাইলগুলো **ঠিক এই ক্রমানুসারে** চালাতে হবে:

```bash
# ১. স্কিমা এবং টেবিল তৈরি
mysql -u root -p < 01_schema.sql

# ২. ট্র্রিগার, প্রসিডিউর, ভিউ ও পারমিশন সেটআপ
mysql -u root -p < 02_logic.sql

# ৩. টেস্ট বা ডেমো ডাটা ইনসার্ট করা
mysql -u root -p < 03_sample_data.sql

# ৪. ডেমো কুয়েরি রান করে পরীক্ষা করা (ঐচ্ছিক)
mysql -u root -p < 04_demo_queries.sql
```

---

## 📂 ৩. ফাইল সমূহের বিস্তারিত বিবরণ

### 📄 1. [`01_schema.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/01_schema.sql) — ডাটাবেজ স্কিমা

এই ফাইলে ডাটাবেজ ও মোট ১০টি প্রধান টেবিল তৈরি করা হয়েছে:

1. **`roles`**: ইউজারের এক্সেস লেভেল নির্দেশ করে (`admin`, `standard`, `premium_business`)।
2. **`users`**: সিস্টেমে নিবন্ধিত ইউজারদের তথ্য সেভ রাখে।
   * প্রাইমারি কি: `user_id`
   * গুরুত্বপূর্ণ কলাম: `email` (UNIQUE), `mobile_banking_provider` (bKash/Rocket/Nagad/Upay), `role_id` (FK to roles)।
3. **`tour_events`**: বিভিন্ন ট্যুর ইভেন্টের বিস্তারিত ডাটা রাখে।
   * প্রাইমারি কি: `tour_id`
   * গুরুত্বপূর্ণ কলাম: `join_code` (UNIQUE 8-character code), `total_expenditure` (ট্যুরের মোট খরচ), `status` (planning/ongoing/completed/cancelled)।
4. **`tour_members`**: কোন ট্যুরে কোন ইউজার জয়েন করেছেন তা ট্র্যাক করে (Users এবং Tour Events-এর Many-to-Many রিলেশনশিপ)।
5. **`expenses`**: ট্যুরের যেকোনো খরচের বিল/এন্ট্রি রাখে।
   * কলামসমূহ: `expense_id`, `tour_id`, `paid_by` (যে টাকা দিয়েছে), `title`, `amount` (DECIMAL)।
6. **`dues`**: খরচের পর কার কাছ থেকে কে কত টাকা পাবে তা নির্ধারণ করে।
   * কলামসমূহ: `due_id`, `expense_id`, `owed_by` (যে টাকা দেবে), `owed_to` (যে টাকা পাবে), `amount`, `status` (pending/requested/approved)।
7. **`audit_log`**: সিকিউরিটি ও হিস্টোরি ট্র্যাকিংয়ের জন্য Dues-এর যেকোনো পরিবর্তন রেকর্ড করে।
8. **`businesses`**: প্রিমিয়াম ইউজারদের বিজনেস প্রোফাইল।
9. **`business_members`**: বিজনেসের পার্টনার/ইনভেস্টরদের রিলেশন ট্র্যাক করে।
10. **`business_transactions`**: বিজনেসের ইনভেস্টমেন্ট, লাভ (Profit), ও খরচের (Expense) ট্রানজেকশন রেকর্ড করে।
11. **`notifications`**: ইউজারদের অ্যালার্ট বা রিকোয়েস্ট বার্তা পাঠানোর জন্য।
12. **`upgrade_requests`**: Standard ইউজার থেকে Premium Business এ আপগ্রেড করার আবেদনপত্র।

---

### 📄 2. [`02_logic.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/02_logic.sql) — বিজনেস লজিক

এই ফাইলে ডাটাবেজ লেভেলের অটোমেশন এবং সিকিউরিটি লজিক দেওয়া হয়েছে:

#### 🔔 Triggers (অটোমেটিক ট্রিগার):
* **`trg_dues_audit_update`**: `dues` টেবিলে টাকা বা স্ট্যাটাস আপডেট হলেই সঙ্গে সঙ্গে পুরাতন ও নতুন মান `audit_log` টেবিলে এন্ট্রি হয়।
* **`trg_expense_insert_update_total`**: নতুন খরচ ঢুকলে স্বয়ংক্রিয়ভাবে সংশ্লিষ্ট ট্যুরের `total_expenditure` বাড়িয়ে দেয়।
* **`trg_expense_update_total`**: কোনো খরচ সংশোধন (Edit) করা হলে ট্যুরের মোট খরচ অ্যাডজাস্ট করে।
* **`trg_expense_delete_total`**: কোনো খরচ মুছে ফেললে (Delete) ট্যুরের মোট খরচ থেকে তা বাদ দেয়।

#### ⚙️ Stored Procedures (প্রসিডিউরসমূহ):
* **`sp_split_expense(p_expense_id)`**:
  * একটি নতুন বিল জমা হলে প্রসিডিউরটি ট্যুরের সদস্য সংখ্যা হিসাব করে বিল প্রদানকারী ব্যতীত বাকি সদস্যদের মধ্যে সমান ভাগে ভাগ করে `dues` টেবিলে এন্ট্রি দেয়।
* **`sp_settle_due(p_due_id, p_approver_id)`**:
  * ডাটা সামঞ্জস্য বজায় রাখতে Transaction ব্যবহার করা হয়েছে।
  * টাকা প্রাপ্ত ব্যক্তি (`owed_to`) অনুমোদন দিলে স্ট্যাটাস `approved` হয় এবং দেনাদার ব্যক্তি একটি সিস্টেম নোটিফিকেশন পায়।
* **`sp_request_due_approval(p_due_id)`**:
  * দেনাদার ব্যক্তি বকেয়া পরিশোধ করলে প্রাপককে অনুমোদনের অনুরোধ জানাতে ব্যবহৃত হয়।

#### 👁️ Views (ভার্চুয়াল সামারি ভিউ):
* **`vw_user_dashboard`**: প্রতিটি ইউজারের মোট বাকি পড়া টাকা, মোট প্রাপ্য টাকা, একটিভ ট্যুর সংখ্যা এবং বিজনেসের ইনভেস্টমেন্ট/লাভের হিসাব এক লাইনে দেখায়।
* **`vw_tour_expense_summary`**: প্রতিটি ট্যুরের নাম, গন্তব্য, মোট খরচ, মেম্বার সংখ্যা এবং জনপ্রতি গড় খরচ হিসাব করে দেখায়।
* **`vw_business_performance`**: বিজনেসের সার্বিক পারফর্মেন্স (মোট ইনভেস্টমেন্ট, মোট প্রফিট ও মোট খরচ) সামারি দেয়।

---

### 📄 3. [`03_sample_data.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/03_sample_data.sql) — টেস্ট ডামি ডাটা

টেস্টিং এবং ডেমোনস্ট্রেশনের জন্য বাস্তবসম্মত ডাটা ইনসার্ট করা হয়েছে:
* **২৪ জন ইউজার**: বিভিন্ন নাম (যেমন: আশিকুর রহমান, আশরাফুল ইসলাম, তারেক রহমান ইত্যাদি)।
* **২২টি ট্যুর ইভেন্ট**: কক্সবাজার, সাজেক, সুন্দরবন, শ্রীমঙ্গল ইত্যাদি।
* **বিবিধ ডাটা**: ট্যুর মেম্বারশিপ, এক্সপেন্স, ডিউ, বিজনেস ট্রানজেকশন এবং নোটিফিকেশন ডাটা।

---

### 📄 4. [`04_demo_queries.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/04_demo_queries.sql) — নমুনা কুয়েরি

প্রজেক্ট রিপোর্ট বা প্রেজেন্টেশনের জন্য প্রয়োজনীয় নমুনা SQL কোয়েরি:
* Basic SELECT, WHERE, ORDER BY, LIMIT (যেমন: সবচেয়ে ব্যয়বহুল ট্যুরসমূহ)।
* GROUP BY ও Aggregate functions (কার কত মোট খরচ হয়েছে)।
* 4-Table JOIN (খরচের বিবরণ ও কার কত টাকা দেনা-পাওনা)।
* Subquery ও Correlated Subquery।
* Stored Procedure কল ও View থেকে ডাটা রিড করা।

---

### 📄 5. [`05_migration_join_code.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/05_migration_join_code.sql) — মাইগ্রেশন v2
* পূর্বের ডাটাবেজে `join_code` কলাম না থাকলে তা যুক্ত করে এবং বিদ্যমান ট্যুরগুলোর জন্য র্যান্ডম ইউনিক ৬ অক্ষরের কোড জেনারেট করে আপডেট করে।

### 📄 6. [`06_migration_v3.sql`](file:///Users/mtarekrahman/Desktop/expensio/database/06_migration_v3.sql) — মাইগ্রেশন v3
* প্রিমিয়াম বিজনেস অ্যাকাউন্ট আপগ্রেড রিকোয়েস্ট ম্যানেজ করার জন্য `upgrade_requests` টেবিল যুক্ত করার স্ক্রিপ্ট।

---

## 🔄 ৪. ডাটাবেজের ওয়ার্কফ্লো (Workflow Example)

1. **নতুন ট্যুর ও মেম্বার সংযোজন:**
   ইউজার ট্যুর তৈরি করলে `tour_events` টেবিলে রো তৈরি হয় এবং একটি ইউনিক `join_code` জেনারেট হয়। অন্যান্য ইউজাররা এই কোড দিয়ে `tour_members` টেবিলে যুক্ত হন।

2. **খরচ ইনপুট ও বিল ভাগ (Expense & Auto-Split):**
   একজন মেম্বার কোনো খরচ জমা দিলে (`expenses` টেবিল):
   - ট্রিগার `trg_expense_insert_update_total` ট্যুরের মোট খরচ বাড়িয়ে দেয়।
   - প্রসিডিউর `sp_split_expense` কল হয়ে বাকীদের নামে `dues` টেবিলে সমান ভাগে দেনা তৈরি করে।

3. **বকেয়া মেটানো (Due Settlement):**
   - দেনাদার টাকা পেমেন্ট করে `sp_request_due_approval` দিয়ে অনুমোদনের রিকোয়েস্ট পাঠায়।
   - পাওনাদার `sp_settle_due` মাধ্যমে তা অনুমোদন করলে `dues` টেবিলের স্ট্যাটাস `approved` হয় এবং ট্রিগার `trg_dues_audit_update`-এর মাধ্যমে `audit_log`-এ এন্ট্রি সেভ হয়।

---
*ডকুমেন্টেশন তৈরীকৃত তারিখ: ১৬ আগস্ট ২০২৬*
