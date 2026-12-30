# Evaluation results

- Date: 2026-12-29 18:40 UTC
- CodeSage commit: `a0eb79debdc6`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| pallets/itsdangerous | 3 | 6 | 0 | 33% |
| All | 3 | 6 | 0 | 33% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| it-001 | How does it notice that a token is too old? | Compares the time stored in the token with the current time. Raises SignatureExpired when the age is more than max_age | Fail: right code not found |
| it-002 | How can I change my secret key without breaking old tokens? | Pass a list of keys, from oldest to newest. The newest key signs, and all keys are tried when a token is checked | Fail: right code not found |
| it-003 | How is a long token made shorter before it goes into a link? | Compresses the data with zlib, only if that makes it shorter. Adds a dot in front to show that it is compressed | Fail: right code not found |
| it-004 | How is the real signing key made from my secret and the salt? | Combines the salt and the secret with a hash function. The way is chosen with key_derivation, the default is django-concat | Pass |
| it-005 | Where are two signatures compared in a safe way? | In SigningAlgorithm.verify_signature, with hmac.compare_digest | Fail: right code not found |
| it-006 | Can I look inside a token without checking its signature? | Yes, with loads_unsafe. It also returns if the signature was valid, and it is meant only for debugging | Pass |
| it-007 | Why can I not use a letter as the separator? | Letters can be part of the signature itself. Signer raises a ValueError for letters, digits and - _ = | Fail: right code not found |
| it-008 | In which database table are the tokens saved? | No answer in the code, it should refuse | Fail: wrong route |
| it-009 | How does it send a token to a user by email? | No answer in the code, it should refuse | Pass |

## Details

### it-001: How does it notice that a token is too old?

- **Result:** Fail: right code not found
- **Expected answer:** Compares the time stored in the token with the current time. Raises SignatureExpired when the age is more than max_age
- **Right code:** `src/itsdangerous/timed.py` TimestampSigner.unsign
- **Code found:** `README.md` FILE, `src/itsdangerous/exc.py` SignatureExpired, `docs/conf.py` FILE
- **Model answer:** none, the code was graded as not enough

### it-002: How can I change my secret key without breaking old tokens?

- **Result:** Fail: right code not found
- **Expected answer:** Pass a list of keys, from oldest to newest. The newest key signs, and all keys are tried when a token is checked
- **Right code:** `src/itsdangerous/signer.py` Signer.verify_signature, `src/itsdangerous/signer.py` _make_keys_list
- **Code found:** `README.md` FILE, `docs/conf.py` FILE, `src/itsdangerous/signer.py` Signer.secret_key
- **Model answer:**

> You can rotate the key instead of replacing it outright.
> `itsdangerous.Signer` stores **all** keys that should be accepted in the
> `secret_keys` list and the `secret_key` property simply returns the **last**
> (one that will be used for signing new tokens)【src/itsdangerous/signer.py:175-180】.
>
> Therefore, to change the secret key without invalidating tokens that were
> created with the previous key you:
>
> 1. Keep the old key in `secret_keys`.
> 2. Append the new key to the end of that list (so it becomes the newest
>    entry).
>
> When you load a token, the signer will try each key in `secret_keys` until
> one verifies the signature, so tokens signed with the old key still work.
> New tokens will be signed with the new key because `secret_key` now points to
> the last element of the list. This key‑rotation mechanism lets you change the
> secret key safely without breaking existing tokens.

### it-003: How is a long token made shorter before it goes into a link?

- **Result:** Fail: right code not found
- **Expected answer:** Compresses the data with zlib, only if that makes it shorter. Adds a dot in front to show that it is compressed
- **Right code:** `src/itsdangerous/url_safe.py` URLSafeSerializerMixin.dump_payload
- **Code found:** `README.md` FILE, `src/itsdangerous/encoding.py` MODULE, `docs/conf.py` FILE
- **Model answer:**

> The token isn’t sent as raw JSON – it is first **compressed** and then **URL‑safe base‑64 encoded**.
>
> * The README notes that “Data is compressed as needed” before being turned into a token【README.md:1-50】.
> * The actual encoding step uses the URL‑safe base‑64 alphabet defined in the library’s `encoding.py` module (lines 41‑46), which maps the binary payload to a compact set of characters (`A‑Z a‑z 0‑9 - _ =`) that can be placed safely in a URL【src/itsdangerous/encoding.py:41-46】.
>
> By compressing the payload and then applying this URL‑safe base‑64 representation, a potentially long token is reduced to a much shorter string that can be embedded directly in a link.

### it-004: How is the real signing key made from my secret and the salt?

- **Result:** Pass
- **Expected answer:** Combines the salt and the secret with a hash function. The way is chosen with key_derivation, the default is django-concat
- **Right code:** `src/itsdangerous/signer.py` Signer.derive_key
- **Code found:** `src/itsdangerous/signer.py` Signer.derive_key, `README.md` FILE, `src/itsdangerous/signer.py` Signer.__init__
- **Model answer:**

> The **real signing key** is not the raw secret you pass in – it is produced by the `Signer.derive_key()` method (see **src/itsdangerous/signer.py** lines 182‑213).
>
> 1. **Which secret is used** – if you do not supply a `secret_key` argument, the method falls back to the newest entry in `self.secret_keys` (the list built from the `secret_key` you gave the signer)【src/itsdangerous/signer.py:186‑188】.
>
> 2. **How the secret is combined with the salt** – the combination depends on the `key_derivation` setting that was chosen when the `Signer` was instantiated (set in `__init__` at lines 151‑159 of the same file). The possible derivations are:
>
>    * **`"concat"`** – the salt is simply concatenated in front of the secret and the result is hashed with the configured digest method.
>      ```python
>      return self.digest_method(self.salt + secret_key).digest()
>      ```
>      (src/itsdangerous/signer.py:191‑192)
>
>    * **`"django-concat"`** – the salt, the literal bytes `b"signer"`, and the secret are concatenated before hashing.
>      ```python
>      return self.digest_method(self.salt + b"signer" + secret_key).digest()
>      ```
>      (src/itsdangerous/signer.py:194‑197)
>
>    * **`"hmac"`** – an HMAC is created with the secret as the HMAC key, the salt is fed as the message, and the HMAC digest is returned.
>      ```python
>      mac = hmac.new(secret_key, digestmod=self.digest_method)
>      mac.update(self.salt)
>      return mac.digest()
>      ```
>      (src/itsdangerous/signer.py:199‑203)
>
>    * **`"none"`** – no derivation is performed; the secret itself is used as the signing key.
>      ```python
>      return secret_key
>      ```
>      (src/itsdangerous/signer.py:205‑206)
>
> 3. **Result** – the bytes returned by one of the branches above become the **real signing key** that the signer later uses for HMAC‑based signatures.
>
> In summary, the real signing key is derived by taking the secret (the last entry of `self.secret_keys`) and, according to the `key_derivation` mode, either hashing `salt+secret`, hashing `salt+"signer"+secret`, HMAC‑hashing the salt with the secret as the HMAC key, or using the secret unchanged. All of this logic lives in **src/itsdangerous/signer.py** lines 182‑213.

### it-005: Where are two signatures compared in a safe way?

- **Result:** Fail: right code not found
- **Expected answer:** In SigningAlgorithm.verify_signature, with hmac.compare_digest
- **Right code:** `src/itsdangerous/signer.py` SigningAlgorithm
- **Code found:** `README.md` FILE, `docs/conf.py` FILE, `src/itsdangerous/signer.py` MODULE
- **Model answer:** none, the code was graded as not enough

### it-006: Can I look inside a token without checking its signature?

- **Result:** Pass
- **Expected answer:** Yes, with loads_unsafe. It also returns if the signature was valid, and it is meant only for debugging
- **Right code:** `src/itsdangerous/serializer.py` Serializer.loads_unsafe, `src/itsdangerous/serializer.py` Serializer._loads_unsafe_impl
- **Code found:** `README.md` FILE, `src/itsdangerous/serializer.py` Serializer.loads_unsafe, `tests/test_itsdangerous/test_serializer.py` TestSerializer.test_loads_unsafe
- **Model answer:**

> Yes. The `Serializer` class provides a **`loads_unsafe`** method that will decode a signed token and return the payload **without** verifying the signature.
>
> * In *src/itsdangerous/serializer.py* lines 349‑365 the method is defined:
>
> ```python
> def loads_unsafe(self, s: str | bytes, salt: str | bytes | None = None) -> tuple[bool, t.Any]:
>     """Like :meth:`loads` but without verifying the signature. This
>     is potentially very dangerous to use depending on how your
>     serializer works. The return value is ``(signature_valid,
>     payload)`` instead of just the payload. The first item will be a
>     boolean that indicates if the signature is valid. This function
>     never fails.
>     …
>     """
>     return self._loads_unsafe_impl(s, salt)
> ```
>
> * The docstring explicitly states that it “does not verify the signature” and returns a tuple `(signature_valid, payload)`.
>
> Therefore, you can look inside (i.e., deserialize) a token without checking its signature by calling `serializer.loads_unsafe(token)`. The tests in *tests/test_itsdangerous/test_serializer.py* (lines 90‑110) also demonstrate this behavior, confirming that the payload is returned even when the signature is invalid. However, the documentation warns that this is “potentially very dangerous” and should be used only for debugging or when you know the serializer is safe.

### it-007: Why can I not use a letter as the separator?

- **Result:** Fail: right code not found
- **Expected answer:** Letters can be part of the signature itself. Signer raises a ValueError for letters, digits and - _ =
- **Right code:** `src/itsdangerous/signer.py` Signer.__init__
- **Code found:** `docs/conf.py` FILE, `README.md` FILE, `tests/test_itsdangerous/test_signer.py` TestSigner.test_invalid_separator
- **Model answer:** none, the code was graded as not enough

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
- **Code found:** `README.md` FILE, `docs/conf.py` FILE, `src/itsdangerous/signer.py` MODULE
- **Model answer:** none, the code was graded as not enough
