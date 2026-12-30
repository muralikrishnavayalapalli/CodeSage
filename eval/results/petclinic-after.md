# Evaluation results

- Date: 2026-12-30 04:26 UTC
- CodeSage commit: `49bf11fdd652`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| spring-projects/spring-petclinic | 9 | 0 | 0 | 100% |
| All | 9 | 0 | 0 | 100% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| pc-001 | What is the longest name that a pet may have? | 30 characters | Pass |
| pc-002 | How is it prevented that one owner has two pets with the same name? | Looks for a pet with the same name of this owner and shows the error 'already exists'. A database rule also catches duplicates | Pass |
| pc-003 | How many owners are shown on one page? | 5 owners | Pass |
| pc-004 | What happens when the search finds only one owner? | Goes directly to the page of this owner | Pass |
| pc-005 | Can I book a visit for yesterday? | No, the date must be after today | Pass |
| pc-006 | Which page shows an error on purpose? | /oups, it throws an exception on purpose | Pass |
| pc-007 | Where can I get the list of vets as JSON? | At /vets | Pass |
| pc-008 | How does a customer pay for a visit? | No answer in the code, it should refuse | Pass |
| pc-009 | Where is the password of a vet checked? | No answer in the code, it should refuse | Pass |

## Details

### pc-001: What is the longest name that a pet may have?

- **Result:** Pass
- **Expected answer:** 30 characters
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java` PetValidator
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java` PetValidator, `src/test/java/org/springframework/samples/petclinic/owner/PetValidatorTests.java` PetValidatorTests.ValidateHasErrors, `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java` MODULE
- **Model answer:**

> The validator defines a constant `MAX_NAME_LENGTH` set to **30** and rejects any name whose length exceeds that value:
>
> - The constant is declared as `private static final int MAX_NAME_LENGTH = 30;`【src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java:34】.
> - The validation check `else if (name.length() > MAX_NAME_LENGTH)` then rejects the value with the message “Name must be no more than 30 characters”【src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java:41‑42】.
>
> Therefore, the longest name a pet may have is **30 characters**.

### pc-002: How is it prevented that one owner has two pets with the same name?

- **Result:** Pass
- **Expected answer:** Looks for a pet with the same name of this owner and shows the error 'already exists'. A database rule also catches duplicates
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processCreationForm, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processUpdateForm
- **Code found:** `src/test/java/org/springframework/samples/petclinic/owner/OwnerTests.java` OwnerTests, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.isDuplicatePetNameViolation, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processUpdateForm
- **Model answer:**

> The application blocks a second pet with the same name for the same owner in two places:
>
> 1. **Controller‑level validation** – When a pet is edited (or created) the `processUpdateForm` method first reads the submitted name and asks the owner whether a pet with that name already exists:
>
>    ```java
>    String petName = pet.getName();
>    if (StringUtils.hasText(petName)) {
>        Pet existingPet = owner.getPet(petName, false);
>        if (existingPet != null && !Objects.equals(existingPet.getId(), pet.getId())) {
>            result.rejectValue("name", "duplicate", "already exists");
>        }
>    }
>    ```
>    (src/main/java/org/springframework/samples/petclinic/owner/PetController.java:144‑155)
>
>    If a different pet with the same name is found, the method adds a validation error (`duplicate`) and aborts the save, preventing two pets with identical names from being persisted for the same owner.
>
> 2. **Database‑level uniqueness constraint** – The `updatePetDetails` call may still raise a `DataIntegrityViolationException`. The controller catches this and checks whether the exception is due to the unique‑owner‑pet‑name constraint:
>
>    ```java
>    private boolean isDuplicatePetNameViolation(DataIntegrityViolationException ex) {
>        String message = ex.getMessage();
>        return message != null && message.toLowerCase().contains("unique_owner_pet_name");
>    }
>    ```
>    (src/main/java/org/springframework/samples/petclinic/owner/PetController.java:202‑205)
>
>    If the exception matches, the same `duplicate` error is added and the form is redisplayed (lines 166‑173). This ensures that even if the validation is bypassed, the underlying database constraint (`unique_owner_pet_name`) will reject the duplicate.
>
> Together, the pre‑save check in `processUpdateForm` and the catch of a `DataIntegrityViolationException` that contains “unique_owner_pet_name” guarantee that an owner cannot have two pets with the same name.

### pc-003: How many owners are shown on one page?

- **Result:** Pass
- **Expected answer:** 5 owners
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.findPaginatedForOwnersLastName
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.findPaginatedForOwnersLastName, `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm
- **Model answer:**

> The owners list is paginated with a fixed page size of **5** owners per page.
> The page size is defined in `OwnerController.findPaginatedForOwnersLastName`:
>
> - **File:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java`
> - **Lines:** 142‑147 – the method creates a `Pageable` with `int pageSize = 5;` and then queries the repository with that pageable.
>
> Thus, each page displays up to **5 owners**.

### pc-004: What happens when the search finds only one owner?

- **Result:** Pass
- **Expected answer:** Goes directly to the page of this owner
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm, `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.initFindForm, `src/test/java/org/springframework/samples/petclinic/owner/OwnerTests.java` OwnerTests
- **Model answer:**

> When the search returns exactly one result, the controller treats it as a single‑owner match and immediately redirects the user to that owner’s detail page.
>
> * In **`src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java`** (lines ≈ 108‑112 of the `processFindForm` method), the code checks `if (ownersResults.getTotalElements() == 1)`.
> * Inside that block it retrieves the sole `Owner` (`owner = ownersResults.iterator().next();`) and returns a redirect string `"redirect:/owners/" + owner.getId();`【src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java:94-131】.
>
> Thus, when only one owner is found, the user is redirected to `/owners/{ownerId}` – the page that shows that owner’s information.

### pc-005: Can I book a visit for yesterday?

- **Result:** Pass
- **Expected answer:** No, the date must be after today
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.processNewVisitForm
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.processNewVisitForm, `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.loadPetWithVisit, `src/test/java/org/springframework/samples/petclinic/owner/VisitControllerTests.java` VisitControllerTests.processNewVisitFormHasErrorsWhenVisitDateIsNotInFuture
- **Model answer:**

> No. The controller only accepts visits whose date is **after** the current day.
>
> * In `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` the method that processes the form contains the guard (lines 97‑102) :
>
> ```java
> if (visit.getDate() != null && !visit.getDate().isAfter(LocalDate.now())) {
>     result.rejectValue("date", "typeMismatch.visitDate");
> }
> ```
>
> The condition `!visit.getDate().isAfter(LocalDate.now())` is true for any date that is today or in the past (e.g., yesterday). When it is true the code adds a field error (`typeMismatch.visitDate`), preventing the visit from being saved.
>
> * The accompanying test in `src/test/java/org/springframework/samples/petclinic/owner/VisitControllerTests.java` (lines 96‑107) verifies that a non‑future date (the test uses `LocalDate.now()`) triggers the same validation error:
>
> ```java
> .andExpect(model().attributeHasFieldErrorCode("visit", "date", "typeMismatch.visitDate"))
> ```
>
> Because the validation rejects any date that is **not after** `LocalDate.now()`, a visit dated yesterday would be rejected in the same way. Therefore, you cannot book a visit for yesterday.

### pc-006: Which page shows an error on purpose?

- **Result:** Pass
- **Expected answer:** /oups, it throws an exception on purpose
- **Right code:** `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` CrashController
- **Code found:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` CrashController, `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` MODULE
- **Model answer:**

> The page that deliberately displays an error is the **`/oups`** endpoint.
>
> * In **`src/main/java/org/springframework/samples/petclinic/system/CrashController.java`** the method `triggerException()` is mapped to `"/oups"` (line 28) and **throws a `RuntimeException`** (lines 30‑33) 【src/main/java/org/springframework/samples/petclinic/system/CrashController.java:28-33】.
>
> * The class comment (lines 1‑27) notes that this controller is “used to showcase what happens when an exception is thrown” and that a view named **`error.html`** has been added to render the resulting error page【src/main/java/org/springframework/samples/petclinic/system/CrashController.java:1-27】.
>
> Therefore, navigating to **`/oups`** intentionally triggers an exception and shows the error page.

### pc-007: Where can I get the list of vets as JSON?

- **Result:** Pass
- **Expected answer:** At /vets
- **Right code:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController
- **Code found:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/test/java/org/springframework/samples/petclinic/vet/VetControllerTests.java` VetControllerTests.showResourcesVetList, `src/main/java/org/springframework/samples/petclinic/vet/Vets.java` Vets
- **Model answer:**

> You can obtain the list of vets in JSON format by sending an HTTP **GET** request to the **`/vets`** endpoint.
>
> * In **`src/main/java/org/springframework/samples/petclinic/vet/VetController.java`** the method
>
>   ```java
>   @GetMapping({ "/vets" })
>   public @ResponseBody Vets showResourcesVetList() { … }
>   ```
>
>   (lines 58‑66) is mapped to **`/vets`** and returns a `Vets` object that Spring MVC automatically serialises to JSON because of the `@ResponseBody` annotation.
>
> * The `Vets` wrapper class (see **`src/main/java/org/springframework/samples/petclinic/vet/Vets.java`**, lines 30‑43) exposes the list through `getVetList()`, which is the collection that gets rendered as the JSON array `vetList`.
>
> Therefore, a request such as:
>
> ```
> GET /vets
> Accept: application/json
> ```
>
> will return a JSON payload like:
>
> ```json
> {
>   "vetList": [
>     { "id": 1, … },
>     { "id": 2, … },
>     …
>   ]
> }
> ```
>
> (Confirmed by the test in **`src/test/java/org/springframework/samples/petclinic/vet/VetControllerTests.java`**, lines 103‑109, which expects JSON at `/vets`).

### pc-008: How does a customer pay for a visit?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.processNewVisitForm, `README.md` FILE, `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.initNewVisitForm
- **Model answer:** none, the code was graded as not enough

### pc-009: Where is the password of a vet checked?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `src/main/java/org/springframework/samples/petclinic/vet/package-info.java` FILE, `src/test/java/org/springframework/samples/petclinic/vet/VetTests.java` VetTests, `src/main/java/org/springframework/samples/petclinic/system/WelcomeController.java` MODULE
- **Model answer:** none, the code was graded as not enough
