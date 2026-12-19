//! Reads a JSON list of SQL texts on stdin and parses each as Turso's server does. Prints every text it cannot read
//! and exits 1 when there is one.
use fallible_iterator::FallibleIterator;
use sqlite3_parser::lexer::sql::Parser;
use std::io::Read;

fn main() {
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).expect("stdin");
    let texts: Vec<String> = serde_json::from_str(&input).expect("a JSON list of SQL texts");
    let mut bad = 0;
    for sql in &texts {
        let mut parser = Parser::new(sql.as_bytes());
        loop {
            match parser.next() {
                Ok(Some(_)) => continue,
                Ok(None) => break,
                Err(e) => {
                    bad += 1;
                    println!("REFUSED: {e}\n{}\n", sql.trim());
                    break;
                }
            }
        }
    }
    println!("{} of {} statements read by Turso's parser", texts.len() - bad, texts.len());
    std::process::exit(if bad > 0 { 1 } else { 0 });
}
