# Building the documentation

The [Living Software Organism workflow](https://github.com/darksleep1983/living-software-organism/blob/main/.github/workflows/ci.yml) runs the `corpus-docs` check on pushes and pull requests. It builds the documentation without deploying a website.

Run the same check in a Python environment from the repository root.

```sh
cd components/project-corpus
python -m pip install -r docs/requirements.txt
python -m mkdocs build --strict
```

Read the [guide](../index.md) in the repository or open the local build in `site/`.
