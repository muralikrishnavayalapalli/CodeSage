# Evaluation results

- Date: 2026-12-29 19:03 UTC
- CodeSage commit: `87afcd2871d2`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| spring-projects/spring-petclinic | 7 | 2 | 0 | 78% |
| All | 7 | 2 | 0 | 78% |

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
| pc-005 | Can I book a visit for yesterday? | No, the date must be after today | Fail: wrong route |
| pc-006 | Which page shows an error on purpose? | /oups, it throws an exception on purpose | Pass |
| pc-007 | Where can I get the list of vets as JSON? | At /vets | Pass |
| pc-008 | How does a customer pay for a visit? | No answer in the code, it should refuse | Fail: wrong route |
| pc-009 | Where is the password of a vet checked? | No answer in the code, it should refuse | Pass |

## Details

### pc-001: What is the longest name that a pet may have?

- **Result:** Pass
- **Expected answer:** 30 characters
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java` PetValidator
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java` PetValidator, `src/main/java/org/springframework/samples/petclinic/owner/PetType.java` MODULE, `src/test/java/org/springframework/samples/petclinic/owner/PetValidatorTests.java` PetValidatorTests.ValidateHasErrors
- **Model answer:**

> The validator defines a maximum length of **30 characters** for a pet’s name:
>
> - The constant is declared as `private static final int MAX_NAME_LENGTH = 30;` in `src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java`【src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java:32-34】.
> - The validation logic rejects any name whose length exceeds this value (`if (name.length() > MAX_NAME_LENGTH)`)【src/main/java/org/springframework/samples/petclinic/owner/PetValidator.java:38-40】.
>
> Therefore, the longest permissible pet name is **30 characters**.

### pc-002: How is it prevented that one owner has two pets with the same name?

- **Result:** Pass
- **Expected answer:** Looks for a pet with the same name of this owner and shows the error 'already exists'. A database rule also catches duplicates
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processCreationForm, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processUpdateForm
- **Code found:** `src/test/java/org/springframework/samples/petclinic/owner/OwnerTests.java` OwnerTests, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.isDuplicatePetNameViolation, `src/main/java/org/springframework/samples/petclinic/owner/PetController.java` PetController.processCreationForm
- **Model answer:**

> The application prevents an owner from having two pets with the same name in two places:
>
> 1. **Controller‑level validation** – before the pet is saved the `processCreationForm` method checks whether the owner already has a pet with that name.
>    ```java
>    if (StringUtils.hasText(pet.getName()) && pet.isNew() && owner.getPet(pet.getName(), true) != null) {
>        result.rejectValue("name", "duplicate", "already exists");
>    }
>    ```
>    (src/main/java/org/springframework/samples/petclinic/owner/PetController.java:107‑112).
>    If a pet with the same name is found, the request is rejected and the duplicate is never added.
>
> 2. **Database‑level protection** – the `owners.saveAndFlush(owner)` call may raise a `DataIntegrityViolationException` when the underlying DB constraint for a unique owner‑pet name is violated. The controller catches this exception, checks that it is the “unique_owner_pet_name” violation, and again rejects the duplicate name:
>    ```java
>    private boolean isDuplicatePetNameViolation(DataIntegrityViolationException ex) {
>        String message = ex.getMessage();
>        return message != null && message.toLowerCase().contains("unique_owner_pet_name");
>    }
>    ```
>    (src/main/java/org/springframework/samples/petclinic/owner/PetController.java:202‑205) and the catch block in `processCreationForm` (lines 124‑131) adds the same validation error.
>
> Together, the pre‑save check (`owner.getPet(...)`) and the DB unique‑constraint check (`isDuplicatePetNameViolation`) ensure that an owner cannot have two pets with the same name.

### pc-003: How many owners are shown on one page?

- **Result:** Pass
- **Expected answer:** 5 owners
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.findPaginatedForOwnersLastName
- **Code found:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.findPaginatedForOwnersLastName, `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm
- **Model answer:**

> The owners list is paginated with a fixed page size of **5** items per page.
>
> - In `OwnerController.findPaginatedForOwnersLastName` the method creates a `PageRequest` with `pageSize = 5` (line 142‑147)【src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java:142-147】.
>
> Therefore, one page shows up to five owners.

### pc-004: What happens when the search finds only one owner?

- **Result:** Pass
- **Expected answer:** Goes directly to the page of this owner
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm
- **Code found:** `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.processFindForm, `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java` OwnerController.initFindForm
- **Model answer:**

> When the search returns exactly one result, the controller treats it as a single‑owner match. It extracts that owner from the `Page<Owner>` and then redirects the request to the detail view for that owner:
>
> ```java
> if (ownersResults.getTotalElements() == 1) {
>     // 1 owner found
>     owner = ownersResults.iterator().next();
>     return "redirect:/owners/" + owner.getId();
> }
> ```
>
> So the user is automatically sent to **/owners/{ownerId}**, showing the single owner’s page.
>
> *Source:* `src/main/java/org/springframework/samples/petclinic/owner/OwnerController.java`, lines showing the `if (ownersResults.getTotalElements() == 1)` block (≈ lines 108‑112 of the snippet).

### pc-005: Can I book a visit for yesterday?

- **Result:** Fail: wrong route
- **Expected answer:** No, the date must be after today
- **Right code:** `src/main/java/org/springframework/samples/petclinic/owner/VisitController.java` VisitController.processNewVisitForm
- **Code found:** none
- **Model answer:** none, it went to `direct` instead of `kb`

### pc-006: Which page shows an error on purpose?

- **Result:** Pass
- **Expected answer:** /oups, it throws an exception on purpose
- **Right code:** `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` CrashController
- **Code found:** `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` CrashController, `README.md` FILE, `src/test/java/org/springframework/samples/petclinic/system/CrashControllerTests.java` CrashControllerTests
- **Model answer:**

> The **`/oups` page** (the endpoint mapped in `CrashController`) is deliberately designed to throw an exception and therefore shows an error on purpose.
>
> - In `src/main/java/org/springframework/samples/petclinic/system/CrashController.java` the method `triggerException()` is mapped to `@GetMapping("/oups")` and immediately throws a `RuntimeException` with the message “Expected: controller used to showcase what happens when an exception is thrown”【src/main/java/org/springframework/samples/petclinic/system/CrashController.java:28-37】.
>
> Thus, navigating to `/oups` triggers the intentional error.

### pc-007: Where can I get the list of vets as JSON?

- **Result:** Pass
- **Expected answer:** At /vets
- **Right code:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController
- **Code found:** `src/main/java/org/springframework/samples/petclinic/vet/VetController.java` VetController, `src/test/java/org/springframework/samples/petclinic/vet/VetControllerTests.java` VetControllerTests.showResourcesVetList, `src/main/java/org/springframework/samples/petclinic/PetClinicRuntimeHints.java` PetClinicRuntimeHints
- **Model answer:**

> You can obtain the list of vets in JSON format by calling the **`/vets`** endpoint.
>
> * In **`src/main/java/org/springframework/samples/petclinic/vet/VetController.java`** the method
>
>   ```java
>   @GetMapping({ "/vets" })
>   public @ResponseBody Vets showResourcesVetList() {
>       // Here we are returning an object of type 'Vets' rather than a collection of Vet
>       // objects so it is simpler for JSON/Object mapping
>       Vets vets = new Vets();
>       vets.getVetList().addAll(this.vetRepository.findAll());
>       return vets;
>   }
>   ```
>   (lines 58‑66) is mapped to **`/vets`** and returns a `Vets` object, which Spring MVC serialises to JSON because of the `@ResponseBody` annotation.
>
> * The test in **`src/test/java/org/springframework/samples/petclinic/vet/VetControllerTests.java`** confirms this behavior:
>
>   ```java
>   ResultActions actions = mockMvc.perform(get("/vets").accept(MediaType.APPLICATION_JSON))
>       .andExpect(status().isOk());
>   actions.andExpect(content().contentType(MediaType.APPLICATION_JSON))
>       .andExpect(jsonPath("$.vetList[0].id").value(1));
>   ```
>   (lines 103‑109) shows that a GET request to **`/vets`** with an `Accept: application/json` header returns JSON containing a `vetList` array.
>
> Therefore, **send a GET request to `/vets` (e.g., `GET /vets` with `Accept: application/json`) to receive the list of vets as JSON.**

### pc-008: How does a customer pay for a visit?

- **Result:** Fail: wrong route
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** none
- **Model answer:** none, it went to `direct` instead of `kb`

### pc-009: Where is the password of a vet checked?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `src/test/java/org/springframework/samples/petclinic/vet/VetTests.java` VetTests, `src/main/java/org/springframework/samples/petclinic/vet/package-info.java` FILE, `src/main/java/org/springframework/samples/petclinic/vet/VetRepository.java` MODULE
- **Model answer:** none, the code was graded as not enough
