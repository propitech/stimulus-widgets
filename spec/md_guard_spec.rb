# frozen_string_literal: true

require "fileutils"
require "open3"
require "tmpdir"

# Each example stages files in a throwaway repository and runs the script CI runs.
RSpec.describe "bin/md-guard" do
  let(:script) { File.expand_path("../bin/md-guard", __dir__) }
  let(:root) { Dir.mktmpdir("md-guard") }

  after { FileUtils.remove_entry(root) }

  def git(*args)
    output, status = Open3.capture2e("git", "-C", root, *args)
    raise "git failed: #{output}" unless status.success?
  end

  def write(path, text = "text\n")
    file = File.join(root, path)
    FileUtils.mkdir_p(File.dirname(file))
    File.write(file, text)
  end

  def stage(*paths)
    git("init", "--quiet")
    paths.each { |path| write(path) }
    git("add", "-A")
  end

  # Returns the combined output and the exit status.
  def guard(dir = root)
    output, status = Open3.capture2e(RbConfig.ruby, script, chdir: dir)
    [output.force_encoding(Encoding::UTF_8), status.exitstatus]
  end

  ["docs/foo.md", "docs/LOUD.MD", "docs/é.md", "docs/README.md", "docs/adr-old/x.md"].each do |path|
    it "fails and names #{path}" do
      stage("README.md", path)
      output, status = guard

      expect(status).to eq(1)
      expect(output).to include("  #{path}\n")
    end
  end

  ["docs/adr/0001-x.md", "docs/adr/sub/x.md"].each do |path|
    it "passes #{path}" do
      stage("README.md", path)

      expect(guard.last).to eq(0)
    end
  end

  it "passes an edit to USAGE.md" do
    stage("README.md", "USAGE.md")
    write("USAGE.md", "more text\n")
    git("add", "-A")

    expect(guard.last).to eq(0)
  end

  it "names every bad file, the allowed paths and where text goes" do
    stage("one.md", "docs/two.md")
    output, status = guard

    expect(status).to eq(1)
    expect(output).to include("  one.md\n", "  docs/two.md\n", "Notion",
                              "Allowed: README.md, USAGE.md, docs/adr/**/*.md")
  end

  it "checks the whole repository when run from a folder inside it" do
    stage("docs/foo.md", "lib/code.rb")

    expect(guard(File.join(root, "lib")).last).to eq(1)
  end

  it "fails outside a git repository" do
    output, status = guard

    expect(status).to eq(1)
    expect(output).to include("could not list")
  end

  it "fails where git lists no file" do
    stage
    output, status = guard

    expect(status).to eq(1)
    expect(output).to include("could not list")
  end
end
