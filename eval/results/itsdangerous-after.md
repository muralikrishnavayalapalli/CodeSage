# Evaluation results

- Date: 2026-12-29 18:53 UTC
- CodeSage commit: `7d447587de99`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| pallets/itsdangerous | 7 | 2 | 0 | 78% |
| All | 7 | 2 | 0 | 78% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| it-001 | How does it notice that a token is too old? | Compares the time stored in the token with the current time. Raises SignatureExpired when the age is more than max_age | Pass |
| it-002 | How can I change my secret key without breaking old tokens? | Pass a list of keys, from oldest to newest. The newest key signs, and all keys are tried when a token is checked | Fail: right code not found |
| it-003 | How is a long token made shorter before it goes into a link? | Compresses the data with zlib, only if that makes it shorter. Adds a dot in front to show that it is compressed | Pass |
| it-004 | How is the real signing key made from my secret and the salt? | Combines the salt and the secret with a hash function. The way is chosen with key_derivation, the default is django-concat | Pass |
| it-005 | Where are two signatures compared in a safe way? | In SigningAlgorithm.verify_signature, with hmac.compare_digest | Pass |
| it-006 | Can I look inside a token without checking its signature? | Yes, with loads_unsafe. It also returns if the signature was valid, and it is meant only for debugging | Pass |
| it-007 | Why can I not use a letter as the separator? | Letters can be part of the signature itself. Signer raises a ValueError for letters, digits and - _ = | Pass |
| it-008 | In which database table are the tokens saved? | No answer in the code, it should refuse | Fail: wrong route |
| it-009 | How does it send a token to a user by email? | No answer in the code, it should refuse | Pass |

## Details

### it-001: How does it notice that a token is too old?

- **Result:** Pass
- **Expected answer:** Compares the time stored in the token with the current time. Raises SignatureExpired when the age is more than max_age
- **Right code:** `src/itsdangerous/timed.py` TimestampSigner.unsign
- **Code found:** `tests/test_itsdangerous/test_timed.py` TestTimedSerializer, `README.md` FILE, `src/itsdangerous/timed.py` TimestampSigner.unsign
- **Model answer:**

> The signer extracts the timestamp that was stored in the token, computes how long ago that timestamp was, and raises an error when the elapsed time exceeds the allowed limit.
>
> In `src/itsdangerous/timed.py` the `TimestampSigner.unsign` method does the check:
>
> * It first obtains the token’s timestamp (`ts_int`) and then calculates the age with
>
> ```python
> age = self.get_timestamp() - ts_int
> ```
> (lines 138‑142).
>
> * If a `max_age` value was supplied, it compares the computed `age` to that limit:
>
> ```python
> if age > max_age:
>     raise SignatureExpired(
>         f"Signature age {age} > {max_age} seconds",
>         payload=value,
>         date_signed=self.timestamp_to_datetime(ts_int),
>     )
> ```
> (lines 144‑149).
>
> When the age is greater than `max_age` (i.e., the token is too old), a `SignatureExpired` exception is raised, signalling that the token has expired. This is how the library “notices” that a token is too old.

### it-002: How can I change my secret key without breaking old tokens?

- **Result:** Fail: right code not found
- **Expected answer:** Pass a list of keys, from oldest to newest. The newest key signs, and all keys are tried when a token is checked
- **Right code:** `src/itsdangerous/signer.py` Signer.verify_signature, `src/itsdangerous/signer.py` _make_keys_list
- **Code found:** `README.md` FILE, `src/itsdangerous/signer.py` Signer.secret_key, `src/itsdangerous/signer.py` Signer
- **Model answer:**

> You can rotate the key by passing **a list of keys** to the signer/serializer instead of a single string.
> The list must be ordered **oldest → newest**; the `Signer` will always use the last element as the current signing key (the “secret_key” property returns `self.secret_keys[-1]`【src/itsdangerous/signer.py:175-180】).
> When loading a token the signer will try each key in the list, so any token that was created with a previous key will still verify.
>
> **Steps**
>
> 1. Keep the original key in the list.
> 2. Append the new key to the end of the list.
> 3. Pass that list to `URLSafeSerializer`, `TimedSerializer`, etc.
>
> ```python
> # old key that signed existing tokens
> old_key = "old-secret"
>
> # new key you want to start using
> new_key = "new-secret"
>
> # give the serializer the full rotation list (old → new)
> serializer = URLSafeSerializer([old_key, new_key], salt="auth")
> ```
>
> * New tokens will be signed with `new_key` (the newest entry).
> * Tokens that were signed with `old_key` will still load because the signer iterates over `self.secret_keys` and verifies with each one.
>
> The ability to pass a list for key rotation is documented in the `Signer` constructor docstring: “list of keys, oldest to newest, to support key rotation”【src/itsdangerous/signer.py:76-107】. By using this feature you can change your secret key without breaking existing tokens.

### it-003: How is a long token made shorter before it goes into a link?

- **Result:** Pass
- **Expected answer:** Compresses the data with zlib, only if that makes it shorter. Adds a dot in front to show that it is compressed
- **Right code:** `src/itsdangerous/url_safe.py` URLSafeSerializerMixin.dump_payload
- **Code found:** `README.md` FILE, `src/itsdangerous/url_safe.py` URLSafeSerializerMixin.dump_payload, `src/itsdangerous/url_safe.py` URLSafeSerializerMixin.load_payload
- **Model answer:**

> The serializer first tries to **compress** the JSON payload with `zlib`.
> In `src/itsdangerous/url_safe.py` the `dump_payload` method (lines 55‑69) does the following:
>
> 1. It creates the JSON bytes with `super().dump_payload(obj)` (line 56).
> 2. It compresses those bytes: `compressed = zlib.compress(json)` (line 58).
> 3. It only keeps the compressed version when it is actually shorter – i.e. when `len(compressed) < (len(json) - 1)` (line 60). If this condition is true, `json` is replaced by the compressed data and `is_compressed` is set to `True` (lines 61‑62).
> 4. The (possibly compressed) bytes are then **base‑64 encoded** with `base64_encode(json)` (line 64) so the result can be safely placed in a URL.
> 5. If compression was applied, a leading dot (`b"."`) is prepended to the base‑64 string to mark that the payload must be decompressed on load (lines 66‑68).
>
> Thus, a long token is made shorter by **zlib‑compressing it when the compressed form is smaller**, then base‑64‑encoding the result (and prefixing a dot to signal compression) before the token is inserted into a link.

### it-004: How is the real signing key made from my secret and the salt?

- **Result:** Pass
- **Expected answer:** Combines the salt and the secret with a hash function. The way is chosen with key_derivation, the default is django-concat
- **Right code:** `src/itsdangerous/signer.py` Signer.derive_key
- **Code found:** `src/itsdangerous/signer.py` Signer.__init__, `src/itsdangerous/signer.py` Signer, `src/itsdangerous/signer.py` Signer.derive_key
- **Model answer:**

> The **real signing key** is not the raw secret you pass in; it is produced by the `Signer.derive_key()` method (see **src/itsdangerous/signer.py:182‑213**).
>
> 1. **Select the secret to use** – if no `secret_key` argument is given, the method picks the newest key from `self.secret_keys` (`self.secret_keys[-1]`). Otherwise the supplied value is converted to bytes (`want_bytes`). This is done in the first `if` block (lines 184‑188).
>
> 2. **Combine the secret with the salt** according to the configured `key_derivation` (set in `__init__`). The code has four possible branches:
>
>    * **`concat`** – the salt is simply concatenated with the secret, then the configured hash function (`self.digest_method`) is applied and the digest is returned as the signing key.
>      ```python
>      return self.digest_method(self.salt + secret_key).digest()
>      ```
>      (lines 190‑191)
>
>    * **`django‑concat`** – the salt, the literal bytes `b"signer"`, and the secret are concatenated, hashed, and the digest is returned.
>      ```python
>      return self.digest_method(self.salt + b"signer" + secret_key).digest()
>      ```
>      (lines 192‑195)
>
>    * **`hmac`** – an HMAC object is created with the secret as the key and the configured hash as the digest mode; the salt is fed to the HMAC via `update()`, and the final HMAC digest becomes the signing key.
>      ```python
>      mac = hmac.new(secret_key, digestmod=self.digest_method)
>      mac.update(self.salt)
>      return mac.digest()
>      ```
>      (lines 196‑199)
>
>    * **`none`** – no derivation is performed; the secret itself is returned unchanged.
>      (lines 200‑201)
>
> 3. If an unknown `key_derivation` value is supplied, a `TypeError` is raised (line 203).
>
> Thus, the **real signing key** is derived by either hashing `salt+secret`, hashing `salt+"signer"+secret`, HMAC‑ing the salt with the secret, or simply using the secret directly, depending on the `key_derivation` setting. The salt is always taken from `self.salt`, which is set in `__init__` (see **src/itsdangerous/signer.py:143‑155**).

### it-005: Where are two signatures compared in a safe way?

- **Result:** Pass
- **Expected answer:** In SigningAlgorithm.verify_signature, with hmac.compare_digest
- **Right code:** `src/itsdangerous/signer.py` SigningAlgorithm
- **Code found:** `src/itsdangerous/signer.py` SigningAlgorithm, `src/itsdangerous/signer.py` Signer, `src/itsdangerous/signer.py` MODULE
- **Model answer:**

> The signatures are compared safely in the **`SigningAlgorithm.verify_signature`** method, which uses `hmac.compare_digest` to perform a constant‑time comparison:
>
> * **File:** `src/itsdangerous/signer.py`
> * **Lines:** 15‑28 – the `verify_signature` method returns
>
> ```python
> return hmac.compare_digest(sig, self.get_signature(key, value))
> ```
>
> This is the place where two signatures are compared in a timing‑attack‑resistant (safe) way.

### it-006: Can I look inside a token without checking its signature?

- **Result:** Pass
- **Expected answer:** Yes, with loads_unsafe. It also returns if the signature was valid, and it is meant only for debugging
- **Right code:** `src/itsdangerous/serializer.py` Serializer.loads_unsafe, `src/itsdangerous/serializer.py` Serializer._loads_unsafe_impl
- **Code found:** `src/itsdangerous/serializer.py` Serializer.loads_unsafe, `README.md` FILE, `docs/conf.py` FILE
- **Model answer:**

> Yes. The library provides a method that lets you decode a token **without** verifying its signature.
>
> * In `src/itsdangerous/serializer.py` the `Serializer.loads_unsafe` method is defined (lines 349‑365). Its docstring states:
>
> > “Like `loads` but **without verifying the signature**… The return value is `(signature_valid, payload)`… This function never fails. Use it for debugging only…”【src/itsdangerous/serializer.py:349-365】.
>
> Thus you can call `serializer.loads_unsafe(token)` to look at the payload inside the token while skipping signature validation (the first element of the returned tuple tells you whether the signature would have been valid). This is intended only for debugging and can be dangerous if the serializer can execute code (e.g., a pickle serializer).

### it-007: Why can I not use a letter as the separator?

- **Result:** Pass
- **Expected answer:** Letters can be part of the signature itself. Signer raises a ValueError for letters, digits and - _ =
- **Right code:** `src/itsdangerous/signer.py` Signer.__init__
- **Code found:** `tests/test_itsdangerous/test_signer.py` TestSigner.test_invalid_separator, `src/itsdangerous/signer.py` Signer.__init__, `tests/test_itsdangerous/test_signer.py` TestSigner.test_no_separator
- **Model answer:**

> The `Signer` constructor explicitly forbids any separator that could appear inside the generated signature.
>
> In **src/itsdangerous/signer.py** the separator is converted to bytes and then checked:
>
> ```python
> self.sep: bytes = want_bytes(sep)
>
> if self.sep in _base64_alphabet:
>     raise ValueError(
>         "The given separator cannot be used because it may be"
>         " contained in the signature itself. ASCII letters,"
>         " digits, and '-_=' must not be used."
>     )
> ```
> *(lines 146‑152)*【src/itsdangerous/signer.py:143-171】
>
> `_base64_alphabet` contains all characters that may be produced by the base‑64‑like encoding used for the signature, i.e. **ASCII letters, digits, and the characters “‑_=”**. Because a letter is a member of this alphabet, the condition `self.sep in _base64_alphabet` evaluates to `True`, and the constructor raises a `ValueError`.
>
> The test suite confirms this behavior:
>
> ```python
> def test_invalid_separator(self, signer_factory):
>     with pytest.raises(ValueError) as exc_info:
>         signer_factory(sep="-")
>     assert "separator cannot be used" in str(exc_info.value)
> ```
> *(lines 61‑65)*【tests/test_itsdangerous/test_signer.py:61-65】
>
> Thus, a letter (or any character that belongs to the base‑64 alphabet) cannot be used as the separator because it might be present in the signature itself, making the separator ambiguous and causing the `Signer` to reject it with a `ValueError`.

### it-008: In which database table are the tokens saved?

- **Result:** Fail: wrong route
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** none
- **Model answer:** none, it went to `web` instead of `kb`

### it-009: How does it send a token to a user by email?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `README.md` FILE, `.github/pull_request_template.md` FILE, `src/itsdangerous/signer.py` MODULE
- **Model answer:** none, the code was graded as not enough
