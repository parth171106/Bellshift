# Optional AWS deployment

The local Cedar path works independently. The template has not been deployed in the development environment. Run this path only in an AWS account you control, after reviewing the public URL and potential charges. A public function can incur costs even when visitors cannot publish. Use a budget alert and remove the stack after review. The proof and ordinary desktop demo need no cloud resources.

## Prepare

Use the [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), Docker and AWS CLI credentials with suitable permissions. Build the UI first. The staging script copies only the Python package, policy, compiled assets and dependency list. The container build is needed for the native Linux Cedar wheel. Never upload the Windows wheel to Lambda.

```sh
python tools/stage.py
sam validate --lint --template-file infra/template.yaml --region ap-south-1
sam build --use-container --template-file infra/template.yaml
sam deploy --guided --region ap-south-1 --stack-name bellshift-demo
```

Create a long random editor key in a password manager. Supply only its SHA-256 hexadecimal digest as EditorDigest in the deployment prompt. This command reads the key without putting it in shell history and prints only the digest.

```sh
python -c "import getpass,hashlib; print(hashlib.sha256(getpass.getpass('Coordinator key ').encode()).hexdigest())"
```

## Validate and remove

The [Function URL](https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html) is public. Both URL permissions are declared, with the general invoke permission scoped to calls via the Function URL. The code checks the editor key on writes. It grants no local editor session. One DynamoDB table holds a conditional, versioned snapshot. A 7-day CloudWatch log group receives request outcomes without headers or request bodies.

Verify the returned URL in a private browser. Confirm the reader test is denied, publishing needs the raw key in the review modal, a different tab gets a conflict, and an old notice link shows the newest version. Check the actual DynamoDB item and CloudWatch outcomes before claiming cloud use. If permissions or the native build fail, retain the local Cedar demo. Never weaken the policy to rescue deployment.

Run `sam delete --stack-name bellshift-demo --region ap-south-1` only for your disposable demo stack when finished. This removes its table and demo records. Check for remaining SAM artefacts and charges in your account.
